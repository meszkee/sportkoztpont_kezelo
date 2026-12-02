-- PályaPont – Sprint 2 Schema, RLS, Atomic RPCs, Invite Links, GPS Check-in, Scoring Rules & Attendance Jobs
-- User Stories: US-03, US-05, US-06, US-07, US-09, US-10, US-14

-- 1. Allow configurable max_points up to 200 on profiles.reliability_points and store GDPR location acceptance
alter table public.profiles
  add column if not exists gdpr_location_accepted_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_reliability_points_check;

alter table public.profiles
  add constraint profiles_reliability_points_check
  check (reliability_points >= 0 and reliability_points <= 200);

-- 2. Scoring Rules configuration table (US-14 / AGI-40, AGI-41)
create table if not exists public.scoring_rules (
  id smallint primary key default 1 check (id = 1),
  no_show_penalty integer not null default 20 check (no_show_penalty >= 0 and no_show_penalty <= 100),
  late_cancel_penalty integer not null default 10 check (late_cancel_penalty >= 0 and late_cancel_penalty <= 100),
  attendance_bonus integer not null default 5 check (attendance_bonus >= 0 and attendance_bonus <= 50),
  restriction_threshold integer not null default 50 check (restriction_threshold >= 0 and restriction_threshold <= 100),
  max_points integer not null default 100 check (max_points >= 50 and max_points <= 200),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.scoring_rules (
  id, no_show_penalty, late_cancel_penalty, attendance_bonus, restriction_threshold, max_points
)
values (1, 20, 10, 5, 50, 100)
on conflict (id) do nothing;

alter table public.scoring_rules enable row level security;
grant select on public.scoring_rules to authenticated;
grant insert, update on public.scoring_rules to authenticated;

drop policy if exists scoring_rules_select_auth on public.scoring_rules;
create policy scoring_rules_select_auth
  on public.scoring_rules for select
  to authenticated
  using (true);

drop policy if exists scoring_rules_manager_insert on public.scoring_rules;
create policy scoring_rules_manager_insert
  on public.scoring_rules for insert
  to authenticated
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists scoring_rules_manager_update on public.scoring_rules;
create policy scoring_rules_manager_update
  on public.scoring_rules for update
  to authenticated
  using ((select private.current_user_role()) = 'manager')
  with check ((select private.current_user_role()) = 'manager');

-- 3. Extend bookings for Sprint 2 statuses, invite token, attendance & no-show revert audit
alter table public.bookings
  drop constraint if exists bookings_status_check;

alter table public.bookings
  add constraint bookings_status_check
  check (status in ('active', 'cancelled', 'cancelled_by_closure', 'completed', 'no_show'));

alter table public.bookings
  add column if not exists invite_token text unique default encode(gen_random_bytes(12), 'hex'),
  add column if not exists checked_in_count integer not null default 0,
  add column if not exists attendance_bonus_awarded boolean not null default false,
  add column if not exists no_show_penalty_applied integer not null default 0,
  add column if not exists no_show_reverted_at timestamptz,
  add column if not exists no_show_revert_reason text,
  add column if not exists no_show_reverted_by uuid references public.profiles(id) on delete set null,
  add column if not exists completed_at timestamptz;

update public.bookings
set invite_token = encode(gen_random_bytes(12), 'hex')
where invite_token is null;

-- 4. Booking participants & attendance table (US-03, US-05, US-06, US-09)
create table if not exists public.booking_participants (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  guest_key text,
  display_name text not null check (char_length(trim(display_name)) >= 2),
  is_organizer boolean not null default false,
  rsvp_status text not null default 'going' check (rsvp_status in ('going', 'not_going', 'pending')),
  rsvp_at timestamptz not null default now(),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  check_in_method text check (check_in_method in ('gps', 'manual')),
  checked_in_by uuid references public.profiles(id) on delete set null,
  check_in_distance_meters integer,
  created_at timestamptz not null default now(),
  check (user_id is not null or guest_key is not null)
);

create unique index if not exists booking_participants_booking_user_uidx
  on public.booking_participants (booking_id, user_id)
  where user_id is not null;

create unique index if not exists booking_participants_booking_guest_uidx
  on public.booking_participants (booking_id, guest_key)
  where guest_key is not null;

create index if not exists booking_participants_booking_status_idx
  on public.booking_participants (booking_id, rsvp_status, checked_in_at);

alter table public.booking_participants enable row level security;
grant select on public.booking_participants to authenticated;

create or replace function private.is_booking_participant(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.booking_participants bp
    where bp.booking_id = p_booking_id
      and bp.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_booking_participant(uuid) from public, anon;
grant execute on function private.is_booking_participant(uuid) to authenticated;

drop policy if exists booking_participants_select_visible on public.booking_participants;
create policy booking_participants_select_visible
  on public.booking_participants for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.bookings b
      where b.id = booking_participants.booking_id
        and b.user_id = (select auth.uid())
    )
    or (select private.is_booking_participant(booking_participants.booking_id))
    or (select private.current_user_role()) in ('manager', 'receptionist')
  );

drop policy if exists bookings_select_own_or_staff on public.bookings;
create policy bookings_select_own_or_staff
  on public.bookings for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_booking_participant(bookings.id))
    or (select private.current_user_role()) in ('manager', 'receptionist')
  );

-- Backfill organizer participants for existing bookings
insert into public.booking_participants (booking_id, user_id, display_name, is_organizer, rsvp_status)
select b.id, b.user_id, b.user_name, true, 'going'
from public.bookings b
where not exists (
  select 1 from public.booking_participants bp
  where bp.booking_id = b.id and bp.user_id = b.user_id
)
on conflict do nothing;

-- 5. Check-in & attendance audit log (US-05, US-09, US-10)
create table if not exists public.checkin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  participant_id uuid references public.booking_participants(id) on delete set null,
  actor_user_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('gps_checkin', 'manual_checkin', 'auto_checkout', 'no_show_marked', 'no_show_reverted')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists checkin_audit_logs_booking_created_idx
  on public.checkin_audit_logs (booking_id, created_at desc);

alter table public.checkin_audit_logs enable row level security;
grant select on public.checkin_audit_logs to authenticated;

drop policy if exists checkin_audit_logs_select_staff_or_owner on public.checkin_audit_logs;
create policy checkin_audit_logs_select_staff_or_owner
  on public.checkin_audit_logs for select
  to authenticated
  using (
    (select private.current_user_role()) in ('manager', 'receptionist')
    or exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.user_id = (select auth.uid())
    )
  );

-- 6. Private helper: Haversine distance in meters
create or replace function private.haversine_meters(
  p_lat1 double precision,
  p_lng1 double precision,
  p_lat2 double precision,
  p_lng2 double precision
)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371000.0 * asin(
    sqrt(
      least(
        1.0,
        power(sin(radians(p_lat2 - p_lat1) / 2.0), 2)
        + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2.0), 2)
      )
    )
  );
$$;

-- 7. Update Sprint 1 RPCs to honor dynamic scoring_rules (US-14) and auto-create organizer participant (US-03/US-06)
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
  if not found then
    raise exception 'A kiválasztott pálya nem található.';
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
    encode(gen_random_bytes(12), 'hex')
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

  select role into v_caller_role from public.profiles where id = v_uid;
  select * into v_booking from public.bookings where id = p_booking_id for update;

  if not found or v_booking.status <> 'active' then
    raise exception 'A foglalás nem található vagy már nem aktív.';
  end if;

  if v_booking.user_id <> v_uid and coalesce(v_caller_role, '') <> 'manager' then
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

  insert into public.notifications (user_id, title, message, type)
  values (
    v_booking.user_id,
    case when v_penalized then format('Késői lemondás (−%s pont)', v_penalty) else 'Foglalás lemondva' end,
    format('%s (%s %s:00) foglalás lemondva.', coalesce(v_court_name, 'Pálya'), v_booking.booking_date, lpad(v_booking.booking_hour::text, 2, '0')),
    case when v_penalized then 'warning' else 'info' end
  );

  return jsonb_build_object('penalized', v_penalized, 'penalty', case when v_penalized then v_penalty else 0 end);
end;
$$;

-- 8. Public invite RPCs (US-03 / AGI-42, AGI-43, AGI-44)
create or replace function public.get_booking_invite_details(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_court public.courts%rowtype;
  v_center public.sport_center_settings%rowtype;
  v_slot_start timestamptz;
  v_slot_end timestamptz;
  v_participants jsonb;
  v_going_count integer;
  v_not_going_count integer;
begin
  select * into v_booking
  from public.bookings
  where invite_token = trim(p_token)
  limit 1;

  if not found then
    raise exception 'Érvénytelen vagy nem létező meghívó link.';
  end if;

  select * into v_court from public.courts where id = v_booking.court_id;
  select * into v_center from public.sport_center_settings where id = 1;

  v_slot_start := (v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest';
  v_slot_end := v_slot_start + interval '1 hour';

  select
    coalesce(jsonb_agg(
      jsonb_build_object(
        'id', bp.id,
        'displayName', bp.display_name,
        'isOrganizer', bp.is_organizer,
        'isRegisteredUser', (bp.user_id is not null),
        'rsvpStatus', bp.rsvp_status,
        'rsvpAt', bp.rsvp_at,
        'checkedInAt', bp.checked_in_at,
        'checkedOutAt', bp.checked_out_at,
        'checkInMethod', bp.check_in_method,
        'checkInDistanceMeters', bp.check_in_distance_meters
      )
      order by bp.is_organizer desc, bp.checked_in_at asc nulls last, bp.rsvp_at asc
    ), '[]'::jsonb),
    count(*) filter (where bp.rsvp_status = 'going'),
    count(*) filter (where bp.rsvp_status = 'not_going')
  into v_participants, v_going_count, v_not_going_count
  from public.booking_participants bp
  where bp.booking_id = v_booking.id;

  return jsonb_build_object(
    'bookingId', v_booking.id,
    'inviteToken', v_booking.invite_token,
    'courtId', v_booking.court_id,
    'courtName', coalesce(v_court.name, 'Pálya'),
    'sport', coalesce(v_court.sport, 'egyeb'),
    'centerName', coalesce(v_center.name, 'PályaPont Sportközpont'),
    'centerAddress', coalesce(v_center.address, ''),
    'centerLatitude', coalesce(v_center.latitude, 47.4735),
    'centerLongitude', coalesce(v_center.longitude, 19.0558),
    'date', v_booking.booking_date,
    'hour', v_booking.booking_hour,
    'organizerName', v_booking.user_name,
    'participantsCount', v_booking.participants_count,
    'totalPrice', v_booking.total_price,
    'status', v_booking.status,
    'isExpired', (now() > v_slot_end or v_booking.status in ('cancelled', 'cancelled_by_closure', 'completed', 'no_show')),
    'canCheckInWindow', (now() >= v_slot_start - interval '15 minutes' and now() <= v_slot_end and v_booking.status = 'active'),
    'goingCount', v_going_count,
    'notGoingCount', v_not_going_count,
    'checkedInCount', v_booking.checked_in_count,
    'participants', v_participants
  );
end;
$$;

revoke all on function public.get_booking_invite_details(text) from public;
grant execute on function public.get_booking_invite_details(text) to anon, authenticated;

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
    if not found then
      raise exception 'Felhasználói profil nem található.';
    end if;

    insert into public.booking_participants (booking_id, user_id, display_name, is_organizer, rsvp_status, rsvp_at)
    values (v_booking.id, v_uid, v_profile.name, (v_booking.user_id = v_uid), p_rsvp_status, now())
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

revoke all on function public.respond_to_booking_invite(text, text, text, text) from public;
grant execute on function public.respond_to_booking_invite(text, text, text, text) to anon, authenticated;

-- 9. GPS Check-in RPC (US-05 / AGI-37, AGI-38)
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
        v_booking.id, v_uid, v_profile.name, (v_booking.user_id = v_uid), 'going', now(), 'gps', v_distance_rounded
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
  if not v_booking.attendance_bonus_awarded then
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

revoke all on function public.checkin_palyapont_booking(uuid, text, double precision, double precision, text, text, boolean) from public;
grant execute on function public.checkin_palyapont_booking(uuid, text, double precision, double precision, text, text, boolean) to anon, authenticated;

-- 10. Receptionist Manual Check-in RPC without GPS (US-09 / AGI-47)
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
      'manual-' || encode(gen_random_bytes(6), 'hex'),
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
    where booking_id = v_booking.id and user_id = v_booking.user_id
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

  if not v_booking.attendance_bonus_awarded then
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

revoke all on function public.receptionist_manual_checkin(uuid, uuid, text) from public;
grant execute on function public.receptionist_manual_checkin(uuid, uuid, text) to authenticated;

-- 11. Receptionist Revert Same-Day No-Show RPC (US-10 / AGI-48)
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
  v_restore_points := case
    when v_booking.no_show_penalty_applied > 0 then v_booking.no_show_penalty_applied
    else coalesce(v_rules.no_show_penalty, 20)
  end;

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

revoke all on function public.revert_palyapont_no_show(uuid, text) from public;
grant execute on function public.revert_palyapont_no_show(uuid, text) to authenticated;

-- 12. Automated 15-min No-Show & End-of-Slot Auto-Checkout Job (US-05 / AGI-39)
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
        no_show_penalty_applied = v_no_show_penalty
    where id = v_rec.id;

    if v_no_show_penalty > 0 then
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

    insert into public.checkin_audit_logs (booking_id, action, details)
    values (
      v_rec.id,
      'no_show_marked',
      jsonb_build_object('penalty', v_no_show_penalty)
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

    if not v_rec.attendance_bonus_awarded and v_bonus > 0 then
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

revoke all on function public.process_palyapont_attendance_jobs() from public;
grant execute on function public.process_palyapont_attendance_jobs() to authenticated, service_role;

-- 13. Realtime publication for live participant list (US-06) & scoring rules (US-14)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'booking_participants'
    ) then
      alter publication supabase_realtime add table public.booking_participants;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'scoring_rules'
    ) then
      alter publication supabase_realtime add table public.scoring_rules;
    end if;
  end if;
end $$;

-- 14. Optional pg_cron schedule (every 5 minutes) if pg_cron extension is enabled on the Supabase project
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('palyapont-attendance-jobs')
    where exists (select 1 from cron.job where jobname = 'palyapont-attendance-jobs');

    perform cron.schedule(
      'palyapont-attendance-jobs',
      '*/5 * * * *',
      'select public.process_palyapont_attendance_jobs();'
    );
  end if;
exception
  when others then
    -- Ignore if pg_cron permissions are unavailable in local/hosted environment
    null;
end $$;
