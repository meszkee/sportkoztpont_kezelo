-- US-15. One record per court/day, with no names, phone numbers or booking identifiers.
-- Retain booked hours when historical opening hours are no longer known.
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
      where (p_sport is null or c.sport = p_sport) and (p_court is null or c.id = p_court)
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

revoke execute on function public.manager_report(date,integer,text,uuid) from public, anon;
grant execute on function public.manager_report(date,integer,text,uuid) to authenticated;
