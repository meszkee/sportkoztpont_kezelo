-- Pilot hardening:
-- 1. Serbian + Hungarian phone normalization
-- 2. Soft-delete (archive) courts instead of cascading away history
-- 3. 14-day booking horizon + max 3 active bookings/day per player
-- 4. Staff (receptionist + manager) booking cancellation; block cancel after check-in or start
-- 5. Participant spam cap on public invite RSVP & guest check-in
-- 6. Waitlist unsubscribe (leave_waitlist)
-- 7. Self-service player account deletion (delete_my_account)

-- 1. Serbian + Hungarian phone normalization
create or replace function private.normalize_booking_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if digits like '00381%' then
    digits := '381' || substr(digits, 6);
  elsif digits like '0036%' then
    digits := '36' || substr(digits, 5);
  elsif digits ~ '^06(20|30|31|50|70)[0-9]{7}$' then
    digits := '36' || substr(digits, 3);
  elsif digits ~ '^06[0-9]{7,8}$' then
    digits := '381' || substr(digits, 2);
  end if;

  if length(digits) not between 9 and 15 then
    raise exception 'Adj meg egy érvényes telefonszámot.';
  end if;
  return digits;
end;
$$;
revoke all on function private.normalize_booking_phone(text) from public, anon, authenticated;

create or replace function private.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  display_name text := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1));
  staff_role text := new.raw_app_meta_data ->> 'palyapont_staff_role';
  phone_number text;
  normalized text;
begin
  if staff_role is not null then
    if staff_role not in ('manager', 'receptionist') then
      raise exception 'Érvénytelen szerepkör.';
    end if;
    perform 1 from public.profiles
      where id = (new.raw_app_meta_data ->> 'palyapont_created_by')::uuid
        and role = 'manager' and is_active for share;
    if not found then raise exception 'Aktív vezetői fiók szükséges.'; end if;
    insert into public.profiles (id, name, email, phone, phone_normalized, role)
      values (new.id, display_name, lower(new.email), '', 'staff:' || new.id, staff_role);
    return new;
  end if;

  phone_number := btrim(new.raw_user_meta_data ->> 'phone');
  normalized := private.normalize_booking_phone(phone_number);

  insert into public.profiles (id, name, email, phone, phone_normalized, role, reliability_points)
    values (new.id, display_name, lower(new.email), phone_number, normalized, 'player', 100);
  insert into public.point_events (user_id, delta, reason)
    values (new.id, 100, 'Kezdő megbízhatósági egyenleg (új regisztráció)');
  insert into public.notifications (user_id, title, message, type)
    values (new.id, 'Üdvözlünk a PályaPontban!', 'A fiókod aktív, 100 megbízhatósági ponttal indulsz.', 'success');
  return new;
end;
$$;

-- 2. Soft-delete courts (preserve completed/no-show history and reports)
alter table public.courts
  add column if not exists is_archived boolean not null default false;

create or replace function public.delete_palyapont_court(p_court_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_cancelled_count integer := 0;
  v_rec record;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  v_role := private.current_user_role();
  if coalesce(v_role, '') <> 'manager' then
    raise exception 'Csak sportközpont vezető törölhet pályát.';
  end if;

  if not exists (select 1 from public.courts where id = p_court_id and not is_archived) then
    raise exception 'A pálya nem található vagy már archiválva van.';
  end if;

  for v_rec in
    select b.id, b.user_id, b.booking_date, b.booking_hour, c.name as booked_court_name
    from public.bookings b
    join public.courts c on c.id = b.court_id
    where b.status = 'active'
      and (
        b.court_id = p_court_id
        or b.court_id in (select sc.id from public.courts sc where sc.parent_court_id = p_court_id)
      )
    for update of b
  loop
    update public.bookings
    set status = 'cancelled_by_closure', cancelled_at = now()
    where id = v_rec.id;

    if v_rec.user_id is not null then
      insert into public.notifications (user_id, title, message, type)
      values (
        v_rec.user_id,
        'Foglalás törölve (pálya megszűnt)',
        format(
          'A(z) %s (%s %s:00) foglalásod törölve lett. Pontlevonás nem történt.',
          v_rec.booked_court_name,
          v_rec.booking_date,
          lpad(v_rec.booking_hour::text, 2, '0')
        ),
        'warning'
      );
    end if;
    v_cancelled_count := v_cancelled_count + 1;
  end loop;

  delete from public.court_closures where court_id = p_court_id;
  update public.courts set parent_court_id = null where parent_court_id = p_court_id;
  update public.courts set is_archived = true, parent_court_id = null, is_divisible_parent = false where id = p_court_id;

  return jsonb_build_object('cancelled_count', v_cancelled_count);
end;
$$;

-- 3. Online booking: reject archived court, enforce 14-day horizon & max 3 active/day
create or replace function public.create_palyapont_booking(
  p_court_id uuid,
  p_date date,
  p_hour smallint,
  p_participants smallint
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_profile public.profiles%rowtype;
  v_court public.courts%rowtype;
  v_rules public.scoring_rules%rowtype;
  v_today date;
  v_day_count integer;
  v_active_count integer;
  v_slot_ts timestamptz;
  v_conflict_exists boolean;
  v_booking public.bookings%rowtype;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'A foglaláshoz be kell jelentkezned.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found or not v_profile.is_active then
    raise exception 'A felhasználói fiók nem aktív.';
  end if;

  if v_profile.role <> 'player' then
    raise exception 'Pályát csak játékos fiókkal lehet foglalni; recepciós és vezető számára ez a funkció nem elérhető.';
  end if;

  select * into v_court from public.courts where id = p_court_id;
  if not found or v_court.is_archived then
    raise exception 'Ez a pálya már nem aktív.';
  end if;

  v_today := (now() at time zone 'Europe/Budapest')::date;
  if p_date is null or p_date < v_today or p_date > v_today + 13 then
    raise exception 'Csak a következő 14 napra lehet időpontot foglalni.';
  end if;

  if p_hour < v_court.open_hour or p_hour >= v_court.close_hour then
    raise exception 'A kiválasztott időpont nyitvatartási időn kívül esik.';
  end if;

  v_slot_ts := (p_date::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Budapest';
  if v_slot_ts < now() - interval '15 minutes' then
    raise exception 'Múltbeli időpontra nem lehet foglalni.';
  end if;

  select * into v_rules from public.scoring_rules where id = 1;
  if not found then
    v_rules.restriction_threshold := 50;
  end if;

  perform pg_advisory_xact_lock(hashtext(p_date::text || ':' || p_hour::text));

  select count(*) into v_day_count
  from public.bookings b
  where b.user_id = v_uid
    and b.status = 'active'
    and b.booking_date = p_date;

  if v_day_count >= 3 then
    raise exception 'Egy napra legfeljebb 3 aktív foglalásod lehet.';
  end if;

  if v_profile.role = 'player' and v_profile.reliability_points < v_rules.restriction_threshold then
    select count(*) into v_active_count
    from public.bookings b
    where b.user_id = v_uid
      and b.status = 'active'
      and ((b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest') >= now() - interval '1 hour';

    if v_active_count >= 1 then
      raise exception '% pont alatti megbízhatósággal (% pont) egyszerre legfeljebb 1 aktív foglalásod lehet.',
        v_rules.restriction_threshold, v_profile.reliability_points;
    end if;
  end if;

  select exists(
    select 1 from public.court_closures cl
    where p_date between cl.start_date and cl.end_date
      and (
        cl.court_id = v_court.id
        or cl.court_id = v_court.parent_court_id
        or cl.court_id in (select c.id from public.courts c where c.parent_court_id = v_court.id)
      )
  ) into v_conflict_exists;

  if v_conflict_exists then
    raise exception 'A pálya vagy a hozzá tartozó terem ebben az időszakban le van zárva.';
  end if;

  select exists(
    select 1 from public.bookings b
    where b.status = 'active'
      and b.booking_date = p_date
      and b.booking_hour = p_hour
      and (
        b.court_id = v_court.id
        or b.court_id = v_court.parent_court_id
        or b.court_id in (select c.id from public.courts c where c.parent_court_id = v_court.id)
      )
  ) into v_conflict_exists;

  if v_conflict_exists then
    raise exception 'Ez az időpont már foglalt vagy ütközik az osztható terem másik foglalásával.';
  end if;

  insert into public.bookings (
    court_id, user_id, user_name, booking_date, booking_hour, participants_count, total_price, status, invite_token
  )
  values (
    v_court.id,
    v_uid,
    v_profile.name,
    p_date,
    p_hour,
    greatest(1, least(40, p_participants)),
    v_court.hourly_rate,
    'active',
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)
  )
  returning * into v_booking;

  insert into public.booking_participants (
    booking_id, user_id, display_name, is_organizer, rsvp_status
  )
  values (
    v_booking.id,
    v_uid,
    v_profile.name,
    true,
    'going'
  );

  insert into public.notifications (user_id, title, message, type)
  values (
    v_uid,
    'Sikeres pályafoglalás',
    format(
      '%s • %s %s:00–%s:00 • Fizetés a helyszínen (%s din).',
      v_court.name,
      p_date,
      lpad(p_hour::text, 2, '0'),
      lpad((p_hour + 1)::text, 2, '0'),
      v_court.hourly_rate
    ),
    'success'
  );

  return v_booking;
end;
$$;

-- Phone booking: also reject archived court
create or replace function public.create_phone_booking(
  p_phone text, p_player_id uuid, p_guest_name text, p_court uuid,
  p_date date, p_hour integer, p_count integer
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  canonical text;
  player public.profiles%rowtype;
  court public.courts%rowtype;
  new_id uuid;
  customer_name text;
  strikes integer;
  threshold integer;
  today date := (now() at time zone 'Europe/Budapest')::date;
begin
  if coalesce(private.current_user_role(), '') not in ('receptionist', 'manager') then
    raise exception 'Aktív recepciós vagy vezetői fiók szükséges.';
  end if;
  canonical := private.normalize_booking_phone(p_phone);
  if p_count is null or p_count not between 1 and 40 then
    raise exception 'A létszám 1–40 fő lehet.';
  end if;
  if p_date is null or p_date not between today and today + 13 or p_hour is null then
    raise exception 'A dátum a következő 14 napra eshet.';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_date::text || ':' || p_hour::text));
  select * into court from public.courts where id = p_court for share;
  if not found or court.is_archived or p_hour < court.open_hour or p_hour >= court.close_hour
    or (p_date::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Budapest'
      < now() - interval '15 minutes' then
    raise exception 'Érvénytelen vagy már nem aktív pálya/időpont.';
  end if;
  if exists (
    select 1 from public.courts related
    where (related.id = court.id or related.id = court.parent_court_id or related.parent_court_id = court.id)
      and (exists (select 1 from public.court_closures cl where cl.court_id = related.id
             and p_date between cl.start_date and cl.end_date)
        or exists (select 1 from public.bookings b where b.court_id = related.id and b.status = 'active'
             and b.booking_date = p_date and b.booking_hour = p_hour))
  ) then
    raise exception 'A pálya vagy a kapcsolódó terem foglalt vagy lezárt.';
  end if;

  select * into player from public.profiles where phone_normalized = canonical for update;
  if player.id is distinct from p_player_id then
    raise exception 'A fiók megváltozott. Keresd meg újra a számot.';
  end if;
  if player.id is not null then
    if not player.is_active or player.role <> 'player' then
      raise exception 'A fiók nem jogosult foglalni.';
    end if;
    select restriction_threshold into threshold from public.scoring_rules where id = 1;
    if player.reliability_points < coalesce(threshold, 50) and exists (
      select 1 from public.bookings b where b.user_id = player.id and b.status = 'active'
        and (b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest'
          >= now() - interval '1 hour'
    ) then
      raise exception 'Az alacsony pontszám miatt egyszerre egy aktív foglalás engedélyezett.';
    end if;
    customer_name := player.name;
  else
    customer_name := trim(coalesce(p_guest_name, ''));
    if length(customer_name) not between 2 and 100 then
      raise exception 'A vendég neve 2–100 karakter lehet.';
    end if;
    select no_shows into strikes from public.guest_phone_penalties where phone = canonical for update;
    if coalesce(strikes, 0) >= 2 then
      raise exception 'Két távolmaradás után csak regisztrált fiókkal lehet foglalni.';
    end if;
  end if;

  insert into public.bookings (
    court_id, user_id, user_name, guest_phone, recorded_by, booking_date,
    booking_hour, participants_count, total_price, status, invite_token
  ) values (
    court.id, player.id, customer_name, case when player.id is null then canonical end,
    auth.uid(), p_date, p_hour, p_count, court.hourly_rate, 'active',
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)
  ) returning id into new_id;
  insert into public.booking_participants (booking_id, user_id, guest_key, display_name, is_organizer, rsvp_status)
    values (new_id, player.id, case when player.id is null then gen_random_uuid()::text end,
      customer_name, true, 'going');
  if player.id is not null then
    insert into public.notifications (user_id, title, message, type) values (
      player.id, 'Telefonos foglalás rögzítve',
      format('%s • %s • %s:00 • %s din', court.name, p_date, lpad(p_hour::text, 2, '0'), court.hourly_rate),
      'success'
    );
  end if;
  return new_id;
end;
$$;

-- Manager report: skip archived courts that have no bookings in the selected window
create or replace function public.manager_report(
  p_start date,
  p_days integer,
  p_sport text default null,
  p_court uuid default null
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.current_user_role() is distinct from 'manager' then
    raise exception 'Vezetői jogosultság szükséges.' using errcode = '42501';
  end if;
  if p_start is null or not isfinite(p_start) or p_days is null or p_days not in (1, 7) then
    raise exception 'Érvénytelen időszak.' using errcode = '22023';
  end if;

  return (
    with scheduled as materialized (
      select b.court_id, b.booking_date, b.booking_hour,
             bool_or(b.status in ('active', 'completed')) as occupied,
             bool_or(b.status = 'no_show') as missed
      from public.bookings b
      where b.booking_date >= p_start and b.booking_date < p_start + p_days
        and b.status in ('active', 'completed', 'no_show')
      group by b.court_id, b.booking_date, b.booking_hour
    ), selected as (
      select c.id, c.open_hour, c.close_hour,
             array(select other.id from public.courts other
                   where other.id = c.parent_court_id or other.parent_court_id = c.id) as related
      from public.courts c
      where (p_sport is null or c.sport = p_sport)
        and (p_court is null or c.id = p_court)
        and (not c.is_archived or exists (select 1 from scheduled s where s.court_id = c.id))
    ), calendar as (
      select c.*, p_start + d as day,
             not exists (select 1 from public.court_closures cl
                         where (cl.court_id = c.id or cl.court_id = any(c.related))
                           and p_start + d between cl.start_date and cl.end_date) as open_day
      from selected c cross join generate_series(0, p_days - 1) d
    ), daily as (
      select cal.id as court_id, cal.day,
             count(*) filter (where s.court_id is not null or (
               cal.open_day and h >= cal.open_hour and h < cal.close_hour
               and not exists (select 1 from scheduled blocking
                               where blocking.booking_date = cal.day and blocking.booking_hour = h
                                 and blocking.court_id = any(cal.related))
             )) as capacity,
             coalesce(array_agg(h order by h) filter (where s.occupied), '{}') as occupied_hours,
             coalesce(array_agg(h order by h) filter (where s.missed), '{}') as missed_hours
      from calendar cal cross join generate_series(0, 23) h
      left join scheduled s on s.court_id = cal.id and s.booking_date = cal.day and s.booking_hour = h
      group by cal.id, cal.day
    )
    select coalesce(jsonb_agg(to_jsonb(daily) order by day, court_id), '[]'::jsonb)
    from daily
  );
end;
$$;

-- 4. Cancellation: allow receptionist + manager, block after check-in or start
create or replace function public.cancel_palyapont_booking(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_caller_role text;
  v_booking public.bookings%rowtype;
  v_rules public.scoring_rules%rowtype;
  v_court_name text;
  v_start_ts timestamptz;
  v_penalized boolean := false;
  v_penalty integer := 10;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  v_caller_role := private.current_user_role();
  if v_caller_role is null then
    raise exception 'Aktív felhasználói fiók szükséges.';
  end if;
  select * into v_booking from public.bookings where id = p_booking_id for update;

  if not found or v_booking.status <> 'active' then
    raise exception 'A foglalás nem található vagy már nem aktív.';
  end if;

  if v_booking.user_id is distinct from v_uid and coalesce(v_caller_role, '') not in ('receptionist', 'manager') then
    raise exception 'Nincs jogosultságod a foglalás lemondásához.';
  end if;

  v_start_ts := (v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest';
  if v_booking.checked_in_count > 0 or now() >= v_start_ts then
    raise exception 'Megkezdett vagy már bejelentkezett foglalást nem lehet lemondani.';
  end if;

  select * into v_rules from public.scoring_rules where id = 1;
  v_penalty := coalesce(v_rules.late_cancel_penalty, 10);

  select name into v_court_name from public.courts where id = v_booking.court_id;

  if v_start_ts - now() < interval '24 hours' and v_booking.user_id = v_uid and coalesce(v_caller_role, '') = 'player' and v_penalty > 0 then
    v_penalized := true;
  end if;

  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id;

  if v_penalized then
    update public.profiles
    set reliability_points = greatest(0, reliability_points - v_penalty)
    where id = v_booking.user_id;

    insert into public.point_events (user_id, delta, reason, booking_id)
    values (
      v_booking.user_id,
      -v_penalty,
      format('Késői lemondás (24 órán belül) – %s (%s)', coalesce(v_court_name, 'Pálya'), v_booking.booking_date),
      v_booking.id
    );
  end if;

  if v_booking.user_id is not null then
    insert into public.notifications (user_id, title, message, type)
    values (
      v_booking.user_id,
      case when v_penalized then format('Késői lemondás (−%s pont)', v_penalty) else 'Foglalás lemondva' end,
      format('%s (%s %s:00) foglalás lemondva.', coalesce(v_court_name, 'Pálya'), v_booking.booking_date, lpad(v_booking.booking_hour::text, 2, '0')),
      case when v_penalized then 'warning' else 'info' end
    );
  end if;

  return jsonb_build_object('penalized', v_penalized, 'penalty', case when v_penalized then v_penalty else 0 end);
end;
$$;

-- 5. Participant spam cap on public invite RSVP & GPS check-in
create or replace function public.respond_to_booking_invite(
  p_token text,
  p_rsvp_status text,
  p_display_name text default null,
  p_guest_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_profile public.profiles%rowtype;
  v_booking public.bookings%rowtype;
  v_slot_end timestamptz;
  v_clean_name text;
  v_already_listed boolean;
  v_participant_count integer;
  v_cap integer;
begin
  if p_rsvp_status not in ('going', 'not_going') then
    raise exception 'Érvénytelen válasz státusz.';
  end if;

  select * into v_booking
  from public.bookings
  where invite_token = trim(p_token)
  for update;

  if not found then
    raise exception 'Érvénytelen vagy nem létező meghívó link.';
  end if;

  v_slot_end := ((v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest') + interval '1 hour';
  if v_booking.status <> 'active' or now() > v_slot_end then
    raise exception 'Ez a meghívó már lejárt vagy a foglalás nem aktív.';
  end if;

  v_cap := least(40, greatest(v_booking.participants_count, 2) + 4);
  v_uid := (select auth.uid());

  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if not found or not v_profile.is_active then
      raise exception 'Aktív felhasználói fiók szükséges.';
    end if;

    select exists(
      select 1 from public.booking_participants bp
      where bp.booking_id = v_booking.id and bp.user_id = v_uid
    ) into v_already_listed;

    if not v_already_listed then
      select count(*) into v_participant_count
      from public.booking_participants bp
      where bp.booking_id = v_booking.id;
      if v_participant_count >= v_cap then
        raise exception 'A foglalás résztvevői kerete megtelt.';
      end if;
    end if;

    insert into public.booking_participants (booking_id, user_id, display_name, is_organizer, rsvp_status, rsvp_at)
    values (v_booking.id, v_uid, v_profile.name, (v_booking.user_id is not distinct from v_uid), p_rsvp_status, now())
    on conflict (booking_id, user_id) where user_id is not null
    do update set
      rsvp_status = excluded.rsvp_status,
      rsvp_at = now(),
      display_name = excluded.display_name;
  else
    v_clean_name := trim(coalesce(p_display_name, ''));
    if char_length(v_clean_name) < 2 then
      raise exception 'Add meg a neved (legalább 2 karakter) a visszajelzéshez.';
    end if;
    if trim(coalesce(p_guest_key, '')) = '' then
      raise exception 'Hiányzó vendég azonosító.';
    end if;

    select exists(
      select 1 from public.booking_participants bp
      where bp.booking_id = v_booking.id and bp.guest_key = trim(p_guest_key)
    ) into v_already_listed;

    if not v_already_listed then
      select count(*) into v_participant_count
      from public.booking_participants bp
      where bp.booking_id = v_booking.id;
      if v_participant_count >= v_cap then
        raise exception 'A foglalás résztvevői kerete megtelt.';
      end if;
    end if;

    insert into public.booking_participants (booking_id, guest_key, display_name, is_organizer, rsvp_status, rsvp_at)
    values (v_booking.id, trim(p_guest_key), v_clean_name, false, p_rsvp_status, now())
    on conflict (booking_id, guest_key) where guest_key is not null
    do update set
      rsvp_status = excluded.rsvp_status,
      rsvp_at = now(),
      display_name = excluded.display_name;
  end if;

  return public.get_booking_invite_details(p_token);
end;
$$;

create or replace function public.checkin_palyapont_booking(
  p_booking_id uuid default null,
  p_invite_token text default null,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_guest_key text default null,
  p_guest_name text default null,
  p_accept_gdpr boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_profile public.profiles%rowtype;
  v_booking public.bookings%rowtype;
  v_center public.sport_center_settings%rowtype;
  v_rules public.scoring_rules%rowtype;
  v_participant public.booking_participants%rowtype;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_distance_m double precision;
  v_distance_rounded integer;
  v_new_checked_in_count integer;
  v_participant_count integer;
  v_cap integer;
  v_bonus_awarded integer := 0;
  v_clean_name text;
begin
  v_uid := (select auth.uid());

  if p_booking_id is not null then
    select * into v_booking from public.bookings where id = p_booking_id for update;
  elsif trim(coalesce(p_invite_token, '')) <> '' then
    select * into v_booking from public.bookings where invite_token = trim(p_invite_token) for update;
  else
    raise exception 'Hiányzó foglalás vagy meghívó azonosító.';
  end if;

  if not found then
    raise exception 'A foglalás nem található.';
  end if;

  if v_booking.status <> 'active' then
    raise exception 'Csak aktív foglalásra lehet bejelentkezni (aktuális státusz: %).', v_booking.status;
  end if;

  v_slot_start := (v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest';
  v_slot_end := v_slot_start + interval '1 hour';

  if now() < v_slot_start - interval '15 minutes' then
    raise exception 'A „Megérkeztem” gomb legkorábban a kezdés előtt 15 perccel aktiválódik.';
  end if;

  if now() > v_slot_end then
    raise exception 'A foglalás időtartama már lejárt.';
  end if;

  if p_latitude is null or p_longitude is null then
    raise exception 'A GPS-pozíció lekérése sikertelen. Kérjük próbáld újra vagy kérd a recepciós kézi bejelentkeztetését.';
  end if;

  select * into v_center from public.sport_center_settings where id = 1;
  v_distance_m := private.haversine_meters(p_latitude, p_longitude, v_center.latitude, v_center.longitude);
  v_distance_rounded := round(v_distance_m)::integer;

  if v_distance_m > 150.0 then
    raise exception 'Túl messze vagy a sportközponttól (% m, limit: 150 m). Lépj közelebb és próbáld újra, vagy kérd a recepciós kézi bejelentkeztetését.', v_distance_rounded;
  end if;

  v_cap := least(40, greatest(v_booking.participants_count, 2) + 4);

  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if not found or not v_profile.is_active then
      raise exception 'Aktív felhasználói fiók szükséges.';
    end if;

    if p_accept_gdpr and v_profile.gdpr_location_accepted_at is null then
      update public.profiles
      set gdpr_location_accepted_at = now()
      where id = v_uid;
    end if;

    select * into v_participant
    from public.booking_participants
    where booking_id = v_booking.id and user_id = v_uid
    for update;

    if not found then
      select count(*) into v_participant_count
      from public.booking_participants where booking_id = v_booking.id;
      if v_participant_count >= v_cap then
        raise exception 'A foglalás résztvevői kerete megtelt.';
      end if;

      insert into public.booking_participants (
        booking_id, user_id, display_name, is_organizer, rsvp_status, checked_in_at, check_in_method, check_in_distance_meters
      )
      values (
        v_booking.id, v_uid, v_profile.name, (v_booking.user_id is not distinct from v_uid), 'going', now(), 'gps', v_distance_rounded
      )
      returning * into v_participant;
    else
      if v_participant.checked_in_at is not null then
        raise exception 'Már sikeresen bejelentkeztél erre a foglalásra.';
      end if;

      update public.booking_participants
      set rsvp_status = 'going',
          checked_in_at = now(),
          check_in_method = 'gps',
          check_in_distance_meters = v_distance_rounded
      where id = v_participant.id
      returning * into v_participant;
    end if;
  else
    if trim(coalesce(p_guest_key, '')) = '' then
      raise exception 'Vendég azonosító szükséges a bejelentkezéshez.';
    end if;
    v_clean_name := trim(coalesce(p_guest_name, ''));

    select * into v_participant
    from public.booking_participants
    where booking_id = v_booking.id and guest_key = trim(p_guest_key)
    for update;

    if not found then
      if char_length(v_clean_name) < 2 then
        raise exception 'Add meg a neved a vendég check-in előtt.';
      end if;
      select count(*) into v_participant_count
      from public.booking_participants where booking_id = v_booking.id;
      if v_participant_count >= v_cap then
        raise exception 'A foglalás résztvevői kerete megtelt.';
      end if;

      insert into public.booking_participants (
        booking_id, guest_key, display_name, is_organizer, rsvp_status, checked_in_at, check_in_method, check_in_distance_meters
      )
      values (
        v_booking.id, trim(p_guest_key), v_clean_name, false, 'going', now(), 'gps', v_distance_rounded
      )
      returning * into v_participant;
    else
      if v_participant.checked_in_at is not null then
        raise exception 'Már sikeresen bejelentkeztél erre a foglalásra.';
      end if;

      update public.booking_participants
      set rsvp_status = 'going',
          checked_in_at = now(),
          check_in_method = 'gps',
          check_in_distance_meters = v_distance_rounded
      where id = v_participant.id
      returning * into v_participant;
    end if;
  end if;

  select count(*) into v_new_checked_in_count
  from public.booking_participants
  where booking_id = v_booking.id
    and checked_in_at is not null;

  update public.bookings
  set checked_in_count = v_new_checked_in_count
  where id = v_booking.id;

  if v_booking.user_id is not null and not v_booking.attendance_bonus_awarded then
    select * into v_rules from public.scoring_rules where id = 1;
    v_bonus_awarded := coalesce(v_rules.attendance_bonus, 5);

    if v_bonus_awarded > 0 then
      update public.profiles
      set reliability_points = least(coalesce(v_rules.max_points, 100), reliability_points + v_bonus_awarded)
      where id = v_booking.user_id;

      insert into public.point_events (user_id, delta, reason, booking_id)
      values (
        v_booking.user_id,
        v_bonus_awarded,
        format('Megjelenés igazolva (GPS check-in) – %s', v_booking.booking_date),
        v_booking.id
      );
    end if;

    update public.bookings
    set attendance_bonus_awarded = true
    where id = v_booking.id;
  end if;

  insert into public.checkin_audit_logs (booking_id, participant_id, actor_user_id, action, details)
  values (
    v_booking.id,
    v_participant.id,
    v_uid,
    'gps_checkin',
    jsonb_build_object('distance_meters', v_distance_rounded, 'guest', (v_uid is null))
  );

  return jsonb_build_object(
    'ok', true,
    'distanceMeters', v_distance_rounded,
    'checkedInCount', v_new_checked_in_count,
    'bonusAwarded', v_bonus_awarded
  );
end;
$$;

-- 6. Waitlist unsubscribe RPC
create or replace function public.leave_waitlist(p_court uuid, p_date date, p_hour integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_entry record;
begin
  if v_actor is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  select e.id, e.booking_id, e.expires_at, b.status
    into v_entry
  from public.waitlist_entries e
  join public.bookings b on b.id = e.booking_id
  where e.user_id = v_actor
    and b.court_id = p_court
    and b.booking_date = p_date
    and b.booking_hour = p_hour
    and b.status in ('active', 'cancelled')
  order by e.created_at desc, e.id desc
  limit 1
  for update of e;

  if not found then
    return false;
  end if;

  delete from public.waitlist_entries where id = v_entry.id;

  if v_entry.status = 'cancelled' and v_entry.expires_at is not null then
    perform private.advance_waitlist(v_entry.booking_id);
  end if;

  return true;
end;
$$;

revoke all on function public.leave_waitlist(uuid, date, integer) from public, anon;
grant execute on function public.leave_waitlist(uuid, date, integer) to authenticated;

-- 7. Self-service player account deletion (anonymizes profile, cancels future bookings, removes waitlist rows)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile public.profiles%rowtype;
begin
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found or not v_profile.is_active then
    raise exception 'Aktív felhasználói fiók szükséges.';
  end if;

  if v_profile.role <> 'player' then
    raise exception 'Dolgozói fiókot a vezető tud inaktiválni.';
  end if;

  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where user_id = v_uid
    and status = 'active'
    and ((booking_date::timestamp + make_interval(hours => booking_hour)) at time zone 'Europe/Budapest') > now();

  delete from public.waitlist_entries where user_id = v_uid;

  update public.profiles
  set name = 'Törölt felhasználó',
      email = 'deleted-' || v_uid::text || '@deleted.local',
      phone = '',
      phone_normalized = 'deleted:' || v_uid::text,
      is_active = false,
      block_reason = 'Felhasználó által törölt fiók'
  where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
