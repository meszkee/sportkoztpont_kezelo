create table public.waitlist_entries (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  unique (booking_id, user_id)
);
create index waitlist_fifo on public.waitlist_entries (booking_id, created_at, id);
alter table public.waitlist_entries enable row level security;
revoke all on public.waitlist_entries from public, anon, authenticated;

-- Resolve masked calendar slots without returning the owner's identity.
create function public.join_waitlist(p_court uuid, p_date date, p_hour integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  target public.bookings%rowtype;
  actor uuid := auth.uid();
  place integer;
begin
  if not exists (select 1 from public.profiles where id = actor and role = 'player' and is_active) then
    raise exception 'Csak játékos iratkozhat fel.';
  end if;
  select * into target from public.bookings
    where court_id = p_court and booking_date = p_date and booking_hour = p_hour
      and status = 'active' for update;
  if not found or target.user_id is not distinct from actor then
    raise exception 'Az időpont nem elérhető a várólistán.';
  end if;
  if ((p_date::timestamp + make_interval(hours => p_hour)) at time zone 'Europe/Budapest')
      <= clock_timestamp() + interval '2 hours' then
    raise exception 'A várólista lezárult.';
  end if;
  insert into public.waitlist_entries (booking_id, user_id) values (target.id, actor)
    on conflict (booking_id, user_id) do nothing;
  select count(*) into place from public.waitlist_entries e
    join public.waitlist_entries mine on mine.booking_id = e.booking_id
    where mine.booking_id = target.id and mine.user_id = actor
      and (e.created_at, e.id) <= (mine.created_at, mine.id);
  return place;
end;
$$;

create function public.my_waitlist_positions()
returns table (court_id uuid, booking_date date, booking_hour smallint, place integer)
language sql stable security definer set search_path = '' as $$
  select b.court_id, b.booking_date, b.booking_hour,
    (select count(*)::integer from public.waitlist_entries e
      where e.booking_id = mine.booking_id
        and (e.created_at, e.id) <= (mine.created_at, mine.id))
  from public.waitlist_entries mine join public.bookings b on b.id = mine.booking_id
  where mine.user_id = auth.uid() and b.status = 'active'
    and ((b.booking_date::timestamp + make_interval(hours => b.booking_hour))
      at time zone 'Europe/Budapest') > now() + interval '2 hours';
$$;

revoke execute on function public.join_waitlist(uuid,date,integer), public.my_waitlist_positions() from public, anon;
grant execute on function public.join_waitlist(uuid,date,integer), public.my_waitlist_positions() to authenticated;
