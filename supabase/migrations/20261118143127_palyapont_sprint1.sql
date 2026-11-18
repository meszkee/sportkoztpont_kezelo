-- PályaPont – Sprint 1 MVP Postgres Schema, RLS, Atomic RPCs & Initial Seed
-- Security & performance guidelines:
-- 1. RLS enabled on all public tables
-- 2. Private schema for SECURITY DEFINER role lookup helper
-- 3. Cached (select auth.uid()) in RLS policies + explicit TO roles
-- 4. Indexed foreign keys + unique partial index for active slot exclusivity
-- 5. Advisory-locked atomic RPCs for US-12 divisible hall & US-02 <50pt rules

create extension if not exists pgcrypto;

-- 1. Private helper schema (not exposed via PostgREST)
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 2. Sport center settings (single center, id = 1)
create table if not exists public.sport_center_settings (
  id smallint primary key default 1 check (id = 1),
  name text not null,
  address text not null,
  latitude double precision not null,
  longitude double precision not null,
  updated_at timestamptz not null default now()
);

alter table public.sport_center_settings enable row level security;
grant select on public.sport_center_settings to anon, authenticated;
grant insert, update on public.sport_center_settings to authenticated;

-- 3. User profiles (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  phone text not null,
  phone_normalized text not null unique check (char_length(phone_normalized) >= 9),
  role text not null default 'player' check (role in ('player', 'receptionist', 'manager')),
  reliability_points integer not null default 100 check (reliability_points >= 0 and reliability_points <= 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
grant select, update on public.profiles to authenticated;

-- Private role helper (now that public.profiles exists)
create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select role
  from public.profiles
  where id = (select auth.uid())
    and is_active = true
  limit 1;
$$;

revoke all on function private.current_user_role() from public, anon;
grant execute on function private.current_user_role() to authenticated;

-- Prevent self-escalation of role / reliability_points by non-privileged client updates
create or replace function private.protect_profile_columns()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text;
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  select role into v_caller_role
  from public.profiles
  where id = (select auth.uid());

  if coalesce(v_caller_role, '') <> 'manager' then
    new.role := old.role;
    new.reliability_points := old.reliability_points;
    new.is_active := old.is_active;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_columns on public.profiles;
create trigger trg_protect_profile_columns
  before update on public.profiles
  for each row
  execute function private.protect_profile_columns();

-- 4. Courts (US-11, US-12 divisible hall)
create table if not exists public.courts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  sport text not null check (sport in ('foci', 'kosarlabda', 'kezilabda', 'vizilabda', 'egyeb')),
  hourly_rate integer not null check (hourly_rate > 0),
  open_hour smallint not null check (open_hour >= 0 and open_hour < 24),
  close_hour smallint not null check (close_hour > 0 and close_hour <= 24 and close_hour > open_hour),
  recommended_capacity smallint not null default 10 check (recommended_capacity >= 1),
  parent_court_id uuid references public.courts(id) on delete set null,
  is_divisible_parent boolean not null default false,
  created_at timestamptz not null default now(),
  check (parent_court_id is null or parent_court_id <> id),
  check (not (is_divisible_parent and parent_court_id is not null))
);

create index if not exists courts_parent_court_id_idx on public.courts (parent_court_id);

alter table public.courts enable row level security;
grant select on public.courts to anon, authenticated;
grant insert, update, delete on public.courts to authenticated;

-- 5. Court closures (US-11)
create table if not exists public.court_closures (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts(id) on delete cascade,
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  reason text not null check (char_length(trim(reason)) >= 3),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists court_closures_court_dates_idx
  on public.court_closures (court_id, start_date, end_date);

alter table public.court_closures enable row level security;
grant select on public.court_closures to authenticated;
grant insert, delete on public.court_closures to authenticated;

-- 6. Bookings (US-02)
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  court_id uuid not null references public.courts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  user_name text not null,
  booking_date date not null,
  booking_hour smallint not null check (booking_hour >= 0 and booking_hour <= 23),
  participants_count smallint not null default 10 check (participants_count >= 1),
  total_price integer not null check (total_price >= 0),
  status text not null default 'active' check (status in ('active', 'cancelled', 'cancelled_by_closure')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz
);

create unique index if not exists bookings_unique_active_slot_idx
  on public.bookings (court_id, booking_date, booking_hour)
  where status = 'active';

create index if not exists bookings_user_id_idx on public.bookings (user_id, booking_date);
create index if not exists bookings_court_date_hour_idx on public.bookings (court_id, booking_date, booking_hour);

alter table public.bookings enable row level security;
grant select on public.bookings to authenticated;

-- 7. Point history events (US-01)
create table if not exists public.point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  reason text not null,
  booking_id uuid references public.bookings(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists point_events_user_id_created_at_idx
  on public.point_events (user_id, created_at desc);
create index if not exists point_events_booking_id_idx
  on public.point_events (booking_id);

alter table public.point_events enable row level security;
grant select on public.point_events to authenticated;

-- 8. In-app notifications (header notification center)
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'warning', 'success')),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_id_created_at_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
grant select, update on public.notifications to authenticated;

-- 9. RLS Policies
drop policy if exists sport_center_select_all on public.sport_center_settings;
create policy sport_center_select_all
  on public.sport_center_settings for select
  to anon, authenticated
  using (true);

drop policy if exists sport_center_manager_insert on public.sport_center_settings;
create policy sport_center_manager_insert
  on public.sport_center_settings for insert
  to authenticated
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists sport_center_manager_update on public.sport_center_settings;
create policy sport_center_manager_update
  on public.sport_center_settings for update
  to authenticated
  using ((select private.current_user_role()) = 'manager')
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists profiles_select_own_or_staff on public.profiles;
create policy profiles_select_own_or_staff
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.current_user_role()) in ('manager', 'receptionist')
  );

drop policy if exists profiles_update_own_or_manager on public.profiles;
create policy profiles_update_own_or_manager
  on public.profiles for update
  to authenticated
  using (
    id = (select auth.uid())
    or (select private.current_user_role()) = 'manager'
  )
  with check (
    id = (select auth.uid())
    or (select private.current_user_role()) = 'manager'
  );

drop policy if exists courts_select_all on public.courts;
create policy courts_select_all
  on public.courts for select
  to anon, authenticated
  using (true);

drop policy if exists courts_manager_insert on public.courts;
create policy courts_manager_insert
  on public.courts for insert
  to authenticated
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists courts_manager_update on public.courts;
create policy courts_manager_update
  on public.courts for update
  to authenticated
  using ((select private.current_user_role()) = 'manager')
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists courts_manager_delete on public.courts;
create policy courts_manager_delete
  on public.courts for delete
  to authenticated
  using ((select private.current_user_role()) = 'manager');

drop policy if exists closures_select_auth on public.court_closures;
create policy closures_select_auth
  on public.court_closures for select
  to authenticated
  using (true);

drop policy if exists closures_manager_insert on public.court_closures;
create policy closures_manager_insert
  on public.court_closures for insert
  to authenticated
  with check ((select private.current_user_role()) = 'manager');

drop policy if exists closures_manager_delete on public.court_closures;
create policy closures_manager_delete
  on public.court_closures for delete
  to authenticated
  using ((select private.current_user_role()) = 'manager');

drop policy if exists bookings_select_own_or_staff on public.bookings;
create policy bookings_select_own_or_staff
  on public.bookings for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.current_user_role()) in ('manager', 'receptionist')
  );

drop policy if exists point_events_select_own_or_staff on public.point_events;
create policy point_events_select_own_or_staff
  on public.point_events for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.current_user_role()) in ('manager', 'receptionist')
  );

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 10. Auth sign-up trigger -> create profile (100 points) + initial point_event
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_phone text;
  v_phone_norm text;
begin
  v_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1));
  v_phone := coalesce(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), '000000000');
  v_phone_norm := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'phone_normalized'), ''),
    regexp_replace(v_phone, '[^0-9]', '', 'g')
  );

  insert into public.profiles (id, name, email, phone, phone_normalized, role, reliability_points)
  values (new.id, v_name, lower(new.email), v_phone, v_phone_norm, 'player', 100);

  insert into public.point_events (user_id, delta, reason)
  values (new.id, 100, 'Kezdő megbízhatósági egyenleg (új regisztráció)');

  insert into public.notifications (user_id, title, message, type)
  values (
    new.id,
    'Üdvözlünk a PályaPontban!',
    'A fiókod aktív, 100 megbízhatósági ponttal indulsz.',
    'success'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_auth_user();

-- 11. Public RPCs

-- Pre-signup uniqueness check (returns booleans only, no PII exposed)
create or replace function public.check_registration_availability(
  p_email text,
  p_phone_normalized text
)
returns table (email_taken boolean, phone_taken boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists(select 1 from public.profiles where email = lower(trim(p_email))) as email_taken,
    exists(select 1 from public.profiles where phone_normalized = trim(p_phone_normalized)) as phone_taken;
$$;

revoke all on function public.check_registration_availability(text, text) from public;
grant execute on function public.check_registration_availability(text, text) to anon, authenticated;

-- Calendar availability RPC (returns slot occupancy without exposing other players' names)
create or replace function public.get_calendar_busy_slots(
  p_start_date date,
  p_end_date date
)
returns table (
  court_id uuid,
  booking_date date,
  booking_hour smallint,
  is_own boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Hitelesítés szükséges.';
  end if;

  return query
  select
    b.court_id,
    b.booking_date,
    b.booking_hour,
    (b.user_id = v_uid) as is_own
  from public.bookings b
  where b.status = 'active'
    and b.booking_date between p_start_date and p_end_date;
end;
$$;

revoke all on function public.get_calendar_busy_slots(date, date) from public;
grant execute on function public.get_calendar_busy_slots(date, date) to authenticated;

-- Atomic booking creation (US-02 + US-11 + US-12)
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

  -- Serialize concurrent bookings on the same date+hour across parent/child courts
  perform pg_advisory_xact_lock(hashtext(p_date::text || ':' || p_hour::text));

  -- Check <50 reliability points limit for players
  if v_profile.role = 'player' and v_profile.reliability_points < 50 then
    select count(*) into v_active_count
    from public.bookings b
    where b.user_id = v_uid
      and b.status = 'active'
      and ((b.booking_date::timestamp + make_interval(hours => b.booking_hour)) at time zone 'Europe/Budapest') >= now() - interval '1 hour';

    if v_active_count >= 1 then
      raise exception '50 pont alatti megbízhatósággal (% pont) egyszerre legfeljebb 1 aktív foglalásod lehet.', v_profile.reliability_points;
    end if;
  end if;

  -- Check closures on court, parent hall, or any child sub-court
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

  -- Check active bookings on court, parent hall, or child sub-courts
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
    court_id, user_id, user_name, booking_date, booking_hour, participants_count, total_price, status
  )
  values (
    v_court.id,
    v_uid,
    v_profile.name,
    p_date,
    p_hour,
    greatest(1, least(40, p_participants)),
    v_court.hourly_rate,
    'active'
  )
  returning * into v_booking;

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

revoke all on function public.create_palyapont_booking(uuid, date, smallint, smallint) from public;
grant execute on function public.create_palyapont_booking(uuid, date, smallint, smallint) to authenticated;

-- Atomic booking cancellation with 24h penalty check (US-02)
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
  v_court_name text;
  v_start_ts timestamptz;
  v_penalized boolean := false;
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

  select name into v_court_name from public.courts where id = v_booking.court_id;
  v_start_ts := (v_booking.booking_date::timestamp + make_interval(hours => v_booking.booking_hour)) at time zone 'Europe/Budapest';

  if v_start_ts - now() < interval '24 hours' and v_booking.user_id = v_uid and coalesce(v_caller_role, '') = 'player' then
    v_penalized := true;
  end if;

  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id;

  if v_penalized then
    update public.profiles
    set reliability_points = greatest(0, reliability_points - 10)
    where id = v_booking.user_id;

    insert into public.point_events (user_id, delta, reason, booking_id)
    values (
      v_booking.user_id,
      -10,
      format('Késői lemondás (24 órán belül) – %s (%s)', coalesce(v_court_name, 'Pálya'), v_booking.booking_date),
      v_booking.id
    );
  end if;

  insert into public.notifications (user_id, title, message, type)
  values (
    v_booking.user_id,
    case when v_penalized then 'Késői lemondás (−10 pont)' else 'Foglalás lemondva' end,
    format('%s (%s %s:00) foglalás lemondva.', coalesce(v_court_name, 'Pálya'), v_booking.booking_date, lpad(v_booking.booking_hour::text, 2, '0')),
    case when v_penalized then 'warning' else 'info' end
  );

  return jsonb_build_object('penalized', v_penalized);
end;
$$;

revoke all on function public.cancel_palyapont_booking(uuid) from public;
grant execute on function public.cancel_palyapont_booking(uuid) to authenticated;

-- Atomic closure creation with affected booking cancellation & notification (US-11)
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

  select role into v_role from public.profiles where id = v_uid;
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
    v_cancelled_count := v_cancelled_count + 1;
  end loop;

  return jsonb_build_object('cancelled_count', v_cancelled_count);
end;
$$;

revoke all on function public.create_palyapont_closure(uuid, date, date, text) from public;
grant execute on function public.create_palyapont_closure(uuid, date, date, text) to authenticated;

-- Atomic court deletion with affected booking cancellation & notification (US-11)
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

  select role into v_role from public.profiles where id = v_uid;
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
    v_cancelled_count := v_cancelled_count + 1;
  end loop;

  delete from public.courts where id = p_court_id;

  return jsonb_build_object('cancelled_count', v_cancelled_count);
end;
$$;

revoke all on function public.delete_palyapont_court(uuid) from public;
grant execute on function public.delete_palyapont_court(uuid) to authenticated;

-- 12. Initial Seed Data (Sport Center + Courts + Divisible Hall)
insert into public.sport_center_settings (id, name, address, latitude, longitude)
values (1, 'PályaPont Sportközpont', '1117 Budapest, Bogdánfy Ödön u. 10.', 47.4735, 19.0558)
on conflict (id) do nothing;

do $$
declare
  v_nagyterem_id uuid;
begin
  if not exists (select 1 from public.courts) then
    insert into public.courts (name, sport, hourly_rate, open_hour, close_hour, recommended_capacity, parent_court_id, is_divisible_parent)
    values ('Nagyterem (Egész csarnok)', 'kezilabda', 6000, 7, 22, 14, null, true)
    returning id into v_nagyterem_id;

    insert into public.courts (name, sport, hourly_rate, open_hour, close_hour, recommended_capacity, parent_court_id, is_divisible_parent)
    values
      ('Nagyterem – Kosár A', 'kosarlabda', 3500, 7, 22, 10, v_nagyterem_id, false),
      ('Nagyterem – Kosár B', 'kosarlabda', 3500, 7, 22, 10, v_nagyterem_id, false),
      ('Műfüves Foci Pálya 1', 'foci', 4500, 8, 22, 12, null, false),
      ('Vízilabda Medence', 'vizilabda', 7500, 6, 21, 14, null, false);
  end if;
end $$;
