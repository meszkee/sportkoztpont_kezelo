-- US-08. Phone guests have no Auth identity. A booking always belongs to
-- either a registered player or a guest identified by their normalized phone.
alter table public.bookings
  alter column user_id drop not null,
  add column guest_phone text check (guest_phone ~ '^[0-9]{9,15}$'),
  add column recorded_by uuid references public.profiles(id) on delete set null,
  add constraint booking_owner_kind check ((user_id is null) <> (guest_phone is null));

create table public.guest_phone_penalties (
  phone text primary key check (phone ~ '^[0-9]{9,15}$'),
  no_shows integer not null check (no_shows >= 0)
);
alter table public.guest_phone_penalties enable row level security;
revoke all on public.guest_phone_penalties from public, anon, authenticated;

-- Count status transitions, not job executions. The penalty survives deletion
-- of a court but is reversed on a justified same-day reception correction.
create function private.track_guest_penalty() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.guest_phone is not null and new.status is distinct from old.status then
    if new.status = 'no_show' then
      insert into public.guest_phone_penalties (phone, no_shows) values (new.guest_phone, 1)
        on conflict (phone) do update set no_shows = public.guest_phone_penalties.no_shows + 1;
    elsif old.status = 'no_show' and new.no_show_reverted_at is not null then
      update public.guest_phone_penalties set no_shows = greatest(0, no_shows - 1)
        where phone = new.guest_phone;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.track_guest_penalty() from public, anon, authenticated;
create trigger phone_penalty_changed after update of status on public.bookings
  for each row execute function private.track_guest_penalty();

-- Same canonical representation as normalizePhone() in src/utils/crypto.ts.
create function private.normalize_booking_phone(p_phone text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
begin
  if digits like '0036%' then
    digits := '36' || substr(digits, 5);
  elsif digits like '06%' and length(digits) >= 10 then
    digits := '36' || substr(digits, 3);
  end if;
  if length(digits) not between 9 and 15 then
    raise exception 'Adj meg egy érvényes telefonszámot.';
  end if;
  return digits;
end;
$$;
revoke all on function private.normalize_booking_phone(text) from public, anon, authenticated;

create function public.lookup_phone_customer(p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  canonical text;
  player public.profiles%rowtype;
  strikes integer;
begin
  if coalesce(private.current_user_role(), '') not in ('receptionist', 'manager') then
    raise exception 'Aktív recepciós vagy vezetői fiók szükséges.';
  end if;
  canonical := private.normalize_booking_phone(p_phone);
  select * into player from public.profiles where phone_normalized = canonical;
  if found and (not player.is_active or player.role <> 'player') then
    raise exception 'Ehhez a telefonszámhoz nem tartozik foglalásra jogosult játékos.';
  end if;
  select no_shows into strikes from public.guest_phone_penalties where phone = canonical;
  return jsonb_build_object('phone', canonical, 'playerId', player.id, 'name', player.name,
    'points', player.reliability_points, 'noShows', coalesce(strikes, 0));
end;
$$;

create function public.create_phone_booking(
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

  -- Match the online booking lock for parent and child court conflicts.
  perform pg_advisory_xact_lock(hashtext(p_date::text || ':' || p_hour::text));
  select * into court from public.courts where id = p_court for share;
  if not found or p_hour < court.open_hour or p_hour >= court.close_hour
    or (p_date::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Budapest'
      < now() - interval '15 minutes' then
    raise exception 'Érvénytelen pálya vagy időpont.';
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

  -- Resolve again at commit time, ignoring any client-supplied customer name
  -- for registered players. A stale lookup requires fresh confirmation.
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
    booking_hour, participants_count, total_price, status
  ) values (
    court.id, player.id, customer_name, case when player.id is null then canonical end,
    auth.uid(), p_date, p_hour, p_count, court.hourly_rate, 'active'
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

revoke all on function public.lookup_phone_customer(text),
  public.create_phone_booking(text,uuid,text,uuid,date,integer,integer) from public, anon;
grant execute on function public.lookup_phone_customer(text),
  public.create_phone_booking(text,uuid,text,uuid,date,integer,integer) to authenticated;

-- Guest-aware variants of existing booking RPCs. CREATE OR REPLACE retains grants.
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

  if v_booking.user_id is distinct from v_uid and coalesce(v_caller_role, '') <> 'manager' then
    raise exception 'Nincs jogosultságod a foglalás lemondásához.';
  end if;

  select * into v_rules from public.scoring_rules where id = 1;
  v_penalty := coalesce(v_rules.late_cancel_penalty, 10);

  select name into v_court_name from public.courts where id = v_booking.court_id;
  v_start_ts := (v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest';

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

create or replace function public.create_palyapont_closure(
  p_court_id uuid,
  p_start_date date,
  p_end_date date,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_court public.courts%rowtype;
  v_cancelled_count integer := 0;
  v_rec record;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  v_role := private.current_user_role();
  if coalesce(v_role, '') <> 'manager' then
    raise exception 'Csak sportközpont vezető zárhat le pályát.';
  end if;

  select * into v_court from public.courts where id = p_court_id;
  if not found then
    raise exception 'Pálya nem található.';
  end if;

  insert into public.court_closures (court_id, start_date, end_date, reason, created_by)
  values (p_court_id, p_start_date, p_end_date, trim(p_reason), v_uid);

  for v_rec in
    select b.id, b.user_id, b.booking_date, b.booking_hour, c.name as booked_court_name
    from public.bookings b
    join public.courts c on c.id = b.court_id
    where b.status = 'active'
      and b.booking_date between p_start_date and p_end_date
      and (
        b.court_id = v_court.id
        or b.court_id = v_court.parent_court_id
        or b.court_id in (select sc.id from public.courts sc where sc.parent_court_id = v_court.id)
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
        'Foglalás törölve pályalezárás miatt',
        format(
          '%s (%s %s:00) foglalásod törölve lett (%s lezárva: %s). Pontlevonás nem történt.',
          v_rec.booked_court_name,
          v_rec.booking_date,
          lpad(v_rec.booking_hour::text, 2, '0'),
          v_court.name,
          trim(p_reason)
        ),
        'warning'
      );
    end if;
    v_cancelled_count := v_cancelled_count + 1;
  end loop;

  return jsonb_build_object('cancelled_count', v_cancelled_count);
end;
$$;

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

  delete from public.courts where id = p_court_id;

  return jsonb_build_object('cancelled_count', v_cancelled_count);
end;
$$;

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

  v_uid := (select auth.uid());

  if v_uid is not null then
    select * into v_profile from public.profiles where id = v_uid;
    if not found or not v_profile.is_active then
      raise exception 'Aktív felhasználói fiók szükséges.';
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

  -- Award attendance bonus once on first check-in (US-05 / US-14)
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

create or replace function public.receptionist_manual_checkin(
  p_booking_id uuid,
  p_participant_id uuid default null,
  p_guest_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_booking public.bookings%rowtype;
  v_rules public.scoring_rules%rowtype;
  v_participant public.booking_participants%rowtype;
  v_new_checked_in_count integer;
  v_bonus_awarded integer := 0;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  select role into v_role from public.profiles where id = v_uid and is_active = true;
  if coalesce(v_role, '') not in ('receptionist', 'manager') then
    raise exception 'Csak recepciós vagy vezető végezhet kézi bejelentkeztetést.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'A foglalás nem található.';
  end if;

  if v_booking.status <> 'active' then
    raise exception 'Csak aktív foglalásnál használható a kézi bejelentkeztetés.';
  end if;

  if p_participant_id is not null then
    select * into v_participant
    from public.booking_participants
    where id = p_participant_id and booking_id = v_booking.id
    for update;

    if not found then
      raise exception 'A kiválasztott résztvevő nem található.';
    end if;

    if v_participant.checked_in_at is not null then
      raise exception 'Ez a résztvevő már be van jelentkezve.';
    end if;

    update public.booking_participants
    set rsvp_status = 'going',
        checked_in_at = now(),
        check_in_method = 'manual',
        checked_in_by = v_uid
    where id = v_participant.id
    returning * into v_participant;
  elsif trim(coalesce(p_guest_name, '')) <> '' then
    insert into public.booking_participants (
      booking_id, guest_key, display_name, is_organizer, rsvp_status, checked_in_at, check_in_method, checked_in_by
    )
    values (
      v_booking.id,
      'manual-' || gen_random_uuid()::text,
      trim(p_guest_name),
      false,
      'going',
      now(),
      'manual',
      v_uid
    )
    returning * into v_participant;
  else
    -- Default: check in the organizer participant
    select * into v_participant
    from public.booking_participants
    where booking_id = v_booking.id and is_organizer
    for update;

    if not found then
      insert into public.booking_participants (
        booking_id, user_id, display_name, is_organizer, rsvp_status, checked_in_at, check_in_method, checked_in_by
      )
      values (
        v_booking.id, v_booking.user_id, v_booking.user_name, true, 'going', now(), 'manual', v_uid
      )
      returning * into v_participant;
    else
      if v_participant.checked_in_at is not null then
        raise exception 'A foglaló már be van jelentkezve.';
      end if;

      update public.booking_participants
      set rsvp_status = 'going',
          checked_in_at = now(),
          check_in_method = 'manual',
          checked_in_by = v_uid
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
        format('Megjelenés igazolva (recepciós kézi check-in) – %s', v_booking.booking_date),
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
    'manual_checkin',
    jsonb_build_object('participant_name', v_participant.display_name)
  );

  return jsonb_build_object(
    'ok', true,
    'checkedInCount', v_new_checked_in_count,
    'bonusAwarded', v_bonus_awarded
  );
end;
$$;

create or replace function public.revert_palyapont_no_show(
  p_booking_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_role text;
  v_booking public.bookings%rowtype;
  v_rules public.scoring_rules%rowtype;
  v_today date;
  v_slot_end timestamptz;
  v_restore_points integer;
  v_new_status text;
  v_court_name text;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  select role into v_role from public.profiles where id = v_uid and is_active = true;
  if coalesce(v_role, '') not in ('receptionist', 'manager') then
    raise exception 'Csak recepciós vagy vezető vonhatja vissza a no-show státuszt.';
  end if;

  if char_length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Kötelező legalább 5 karakteres indoklást megadni.';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'A foglalás nem található.';
  end if;

  if v_booking.status <> 'no_show' then
    raise exception 'Csak no-show státuszú foglalás vonható vissza.';
  end if;

  v_today := (now() at time zone 'Europe/Budapest')::date;
  if v_booking.booking_date <> v_today then
    raise exception 'Csak az aznapi (%s) no-show foglalások vonhatók vissza.', v_today;
  end if;

  select * into v_rules from public.scoring_rules where id = 1;
  v_restore_points := case when v_booking.user_id is null then 0 else v_booking.no_show_penalty_applied end;

  v_slot_end := ((v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest') + interval '1 hour';
  v_new_status := case when now() > v_slot_end then 'completed' else 'active' end;

  update public.bookings
  set status = v_new_status,
      no_show_reverted_at = now(),
      no_show_revert_reason = trim(p_reason),
      no_show_reverted_by = v_uid,
      completed_at = case when v_new_status = 'completed' then now() else completed_at end
  where id = v_booking.id;

  if v_restore_points > 0 then
    update public.profiles
    set reliability_points = least(coalesce(v_rules.max_points, 100), reliability_points + v_restore_points)
    where id = v_booking.user_id;

    insert into public.point_events (user_id, delta, reason, booking_id)
    values (
      v_booking.user_id,
      v_restore_points,
      format('No-show visszavonva (recepció): %s', trim(p_reason)),
      v_booking.id
    );
  end if;

  select name into v_court_name from public.courts where id = v_booking.court_id;

  if v_booking.user_id is not null then
    insert into public.notifications (user_id, title, message, type)
    values (
      v_booking.user_id,
      format('No-show visszavonva (+%s pont)', v_restore_points),
      format(
        '%s (%s %s:00) no-show státuszát a recepció visszavonta. Indoklás: %s',
        coalesce(v_court_name, 'Pálya'),
        v_booking.booking_date,
        lpad(v_booking.booking_hour::text, 2, '0'),
        trim(p_reason)
      ),
      'success'
    );
  end if;

  insert into public.checkin_audit_logs (booking_id, actor_user_id, action, details)
  values (
    v_booking.id,
    v_uid,
    'no_show_reverted',
    jsonb_build_object('reason', trim(p_reason), 'restored_points', v_restore_points, 'new_status', v_new_status)
  );

  return jsonb_build_object(
    'ok', true,
    'restoredPoints', v_restore_points,
    'newStatus', v_new_status
  );
end;
$$;

create or replace function public.process_palyapont_attendance_jobs()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rules public.scoring_rules%rowtype;
  v_no_show_penalty integer;
  v_bonus integer;
  v_max_pts integer;
  v_rec record;
  v_no_show_count integer := 0;
  v_completed_count integer := 0;
begin
  select * into v_rules from public.scoring_rules where id = 1;
  v_no_show_penalty := coalesce(v_rules.no_show_penalty, 20);
  v_bonus := coalesce(v_rules.attendance_bonus, 5);
  v_max_pts := coalesce(v_rules.max_points, 100);

  -- A) 15-minute no-show check
  for v_rec in
    select b.id, b.user_id, b.booking_date, b.booking_hour, c.name as court_name
    from public.bookings b
    join public.courts c on c.id = b.court_id
    where b.status = 'active'
      and b.checked_in_count = 0
      and b.no_show_reverted_at is null
      and now() >= ((b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest') + interval '15 minutes'
    for update of b skip locked
  loop
    update public.bookings
    set status = 'no_show',
        no_show_penalty_applied = case when v_rec.user_id is null then 0 else v_no_show_penalty end
    where id = v_rec.id;

    if v_rec.user_id is not null and v_no_show_penalty > 0 then
      update public.profiles
      set reliability_points = greatest(0, reliability_points - v_no_show_penalty)
      where id = v_rec.user_id;

      insert into public.point_events (user_id, delta, reason, booking_id)
      values (
        v_rec.user_id,
        -v_no_show_penalty,
        format('Automatikus no-show (15 perc check-in nélkül) – %s (%s)', v_rec.court_name, v_rec.booking_date),
        v_rec.id
      );
    end if;

    if v_rec.user_id is not null then
      insert into public.notifications (user_id, title, message, type)
      values (
        v_rec.user_id,
        format('Automatikus no-show (−%s pont)', v_no_show_penalty),
        format(
          '%s (%s %s:00) foglaláson 15 percig nem történt bejelentkezés.',
          v_rec.court_name,
          v_rec.booking_date,
          lpad(v_rec.booking_hour::text, 2, '0')
        ),
        'warning'
      );
    end if;

    insert into public.checkin_audit_logs (booking_id, action, details)
    values (
      v_rec.id,
      'no_show_marked',
      jsonb_build_object('penalty', case when v_rec.user_id is null then 0 else v_no_show_penalty end)
    );

    v_no_show_count := v_no_show_count + 1;
  end loop;

  -- B) End-of-slot auto-checkout & completion for checked-in bookings
  for v_rec in
    select b.id, b.user_id, b.booking_date, b.booking_hour, b.attendance_bonus_awarded, c.name as court_name,
      ((b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest') + interval '1 hour' as slot_end
    from public.bookings b
    join public.courts c on c.id = b.court_id
    where b.status = 'active'
      and b.checked_in_count > 0
      and now() >= ((b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest') + interval '1 hour'
    for update of b skip locked
  loop
    update public.booking_participants
    set checked_out_at = v_rec.slot_end
    where booking_id = v_rec.id
      and checked_in_at is not null
      and checked_out_at is null;

    if v_rec.user_id is not null and not v_rec.attendance_bonus_awarded and v_bonus > 0 then
      update public.profiles
      set reliability_points = least(v_max_pts, reliability_points + v_bonus)
      where id = v_rec.user_id;

      insert into public.point_events (user_id, delta, reason, booking_id)
      values (
        v_rec.user_id,
        v_bonus,
        format('Megjelenés jutalma – %s (%s)', v_rec.court_name, v_rec.booking_date),
        v_rec.id
      );
    end if;

    update public.bookings
    set status = 'completed',
        completed_at = now(),
        attendance_bonus_awarded = true
    where id = v_rec.id;

    insert into public.checkin_audit_logs (booking_id, action, details)
    values (
      v_rec.id,
      'auto_checkout',
      jsonb_build_object('slot_end', v_rec.slot_end)
    );

    v_completed_count := v_completed_count + 1;
  end loop;

  return jsonb_build_object(
    'no_show_count', v_no_show_count,
    'completed_count', v_completed_count
  );
end;
$$;
