-- Use the installed pgcrypto schema even with an empty definer search_path.
do $$
declare
  fn regprocedure;
  crypto_schema name;
begin
  select n.nspname into strict crypto_schema from pg_extension e
    join pg_namespace n on n.oid=e.extnamespace where e.extname='pgcrypto';
  for fn in select p.oid::regprocedure from pg_proc p
    where p.pronamespace='public'::regnamespace and p.prokind='f'
    and p.proname='create_palyapont_booking'
    and p.prosrc like '%encode(gen_random_bytes(%'
  loop
    execute replace(pg_get_functiondef(fn),'encode(gen_random_bytes(',
      format('encode(%I.gen_random_bytes(',crypto_schema));
  end loop;
end $$;

alter table public.waitlist_entries add column expires_at timestamptz;
create unique index waitlist_one_offer on public.waitlist_entries(booking_id) where expires_at is not null;
create table private.waitlist_mail (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  subject text not null, body text not null,
  valid_until timestamptz not null,
  entry_id bigint references public.waitlist_entries on delete cascade,
  retry_at timestamptz not null default now(), sent_at timestamptz
);
revoke all on private.waitlist_mail from public, anon, authenticated;

create function private.advance_waitlist(target uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  b public.bookings%rowtype;
  entry public.waitlist_entries%rowtype;
  starts timestamptz;
  cutoff timestamptz;
  at_time timestamptz;
  details text;
  subject_text text;
  message_text text;
begin
  select * into b from public.bookings where id=target and status='cancelled' for update;
  if not found then return; end if;
  at_time := clock_timestamp();
  starts := (b.booking_date::timestamp + make_interval(hours=>b.booking_hour)) at time zone 'Europe/Budapest';
  cutoff := starts - interval '2 hours';
  delete from public.waitlist_entries e where e.booking_id=target and
    (starts <= at_time or not exists (select 1 from public.profiles p where p.id=e.user_id and p.is_active));
  select format('%s • %s %s:00', c.name, b.booking_date, lpad(b.booking_hour::text,2,'0'))
    into details from public.courts c where c.id=b.court_id;
  if at_time >= cutoff then
    subject_text := 'Szabad időpont';
    message_text := details || ' • A pálya most bárki számára foglalható.';
    insert into public.notifications(user_id,title,message,type)
      select user_id,subject_text,message_text,'info' from public.waitlist_entries where booking_id=target;
    insert into private.waitlist_mail(user_id,subject,body,valid_until)
      select user_id,subject_text,message_text,starts from public.waitlist_entries where booking_id=target;
    delete from public.waitlist_entries where booking_id=target;
    return;
  end if;
  delete from public.waitlist_entries where booking_id=target and expires_at <= at_time;
  select * into entry from public.waitlist_entries where booking_id=target order by created_at,id limit 1;
  if not found or entry.expires_at is not null then return; end if;
  entry.expires_at := least(at_time + interval '30 minutes', cutoff);
  update public.waitlist_entries set expires_at=entry.expires_at where id=entry.id;
  subject_text := 'Te következel a várólistán';
  message_text := details || ' • A PályaPont naptárában eddig foglalhatod le: ' ||
    to_char(entry.expires_at at time zone 'Europe/Budapest','YYYY.MM.DD. HH24:MI') || ' (budapesti idő).';
  insert into public.notifications(user_id,title,message,type) values(entry.user_id,subject_text,message_text,'info');
  insert into private.waitlist_mail(user_id,subject,body,valid_until,entry_id)
    values(entry.user_id,subject_text,message_text,entry.expires_at,entry.id);
end;
$$;

create function private.start_waitlist() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='cancelled' then
    perform private.advance_waitlist(new.id);
  else
    delete from public.waitlist_entries where booking_id=new.id;
  end if;
  return new;
end;
$$;
create trigger start_waitlist after update of status on public.bookings
  for each row when (old.status='active' and new.status<>'active') execute function private.start_waitlist();

-- The same gate covers online, telephone and replayed offline bookings.
-- AFTER INSERT permits transferring queued rows to the new booking in the same transaction.
create function private.protect_waitlist() returns trigger language plpgsql security definer set search_path='' as $$
declare
  previous record;
  recipient uuid;
begin
  perform pg_advisory_xact_lock(hashtext(new.booking_date::text || ':' || new.booking_hour::text));
  for previous in
    select b.id, b.court_id from public.bookings b
    join public.courts court on court.id=new.court_id
    where b.booking_date=new.booking_date and b.booking_hour=new.booking_hour and b.status='cancelled'
      and (b.court_id=new.court_id or b.court_id=court.parent_court_id or
           b.court_id in (select id from public.courts where parent_court_id=new.court_id))
      and exists(select 1 from public.waitlist_entries where booking_id=b.id)
    order by b.id for update of b
  loop
    perform private.advance_waitlist(previous.id);
    select user_id into recipient from public.waitlist_entries where booking_id=previous.id and expires_at is not null;
    if not found then continue; end if;
    if previous.court_id<>new.court_id or recipient is distinct from new.user_id or recipient is distinct from auth.uid() then
      raise exception 'A pályát egy várólistás játékosnak tartjuk fenn.';
    end if;
    delete from public.waitlist_entries where booking_id=previous.id and user_id=recipient;
    update public.waitlist_entries set booking_id=new.id where booking_id=previous.id;
  end loop;
  return new;
end;
$$;
create trigger protect_waitlist after insert on public.bookings for each row
  when (new.status='active') execute function private.protect_waitlist();

create function private.end_closed_waitlists() returns trigger language plpgsql security definer set search_path='' as $$
begin
  delete from public.waitlist_entries e using public.bookings b, public.courts c
    where b.id=e.booking_id and c.id=b.court_id and b.booking_date between new.start_date and new.end_date
    and (c.id=new.court_id or c.parent_court_id=new.court_id
       or c.id=(select parent_court_id from public.courts where id=new.court_id));
  return new;
end;
$$;
create trigger end_closed_waitlists after insert on public.court_closures
  for each row execute function private.end_closed_waitlists();

create function public.calendar_waitlist_holds()
returns table(slot_key text, court_id uuid, booking_date date, booking_hour smallint, is_mine boolean, expires_at timestamptz)
language sql stable security definer set search_path='' as $$
  select concat(b.court_id,'/',b.booking_date,'/',b.booking_hour),b.court_id,b.booking_date,b.booking_hour,
    e.user_id=auth.uid(),e.expires_at
  from public.waitlist_entries e join public.bookings b on e.booking_id=b.id
  where b.status='cancelled' and e.expires_at>now() and private.current_user_role() is not null;
$$;
revoke all on function public.calendar_waitlist_holds() from public, anon;
grant execute on function public.calendar_waitlist_holds() to authenticated;

create function private.run_waitlist_jobs() returns void language plpgsql security definer set search_path='' as $$
declare
  target uuid;
begin
  for target in
    select b.id from public.bookings b where b.status='cancelled'
      and exists (select 1 from public.waitlist_entries e where e.booking_id=b.id)
      and not exists (select 1 from public.waitlist_entries e join public.profiles p on e.user_id=p.id
                      where e.booking_id=b.id and e.expires_at>now() and p.is_active)
    order by b.id for update skip locked
  loop
    perform private.advance_waitlist(target);
  end loop;
  delete from private.waitlist_mail where valid_until<=now() or sent_at is not null;
end;
$$;
revoke all on function private.advance_waitlist(uuid), private.run_waitlist_jobs(),
  private.protect_waitlist(), private.start_waitlist(), private.end_closed_waitlists() from public, anon, authenticated;

-- A single worker reserves a batch for two minutes. Retries use the same provider idempotency key.
create function public.claim_waitlist_mail()
returns table(mail_id bigint, email text, subject text, body text)
language sql security definer set search_path='' as $$
  with batch as (
    select m.id from private.waitlist_mail m where m.retry_at<=now() and m.sent_at is null and m.valid_until>now()
      order by m.id limit 20 for update skip locked
  )
  update private.waitlist_mail m set retry_at=now()+interval '2 minutes'
    from batch, public.profiles p where m.id=batch.id and p.id=m.user_id and p.is_active
    returning m.id,p.email,m.subject,m.body;
$$;
create function public.finish_waitlist_mail(p_id bigint) returns void language sql security definer set search_path='' as $$
  update private.waitlist_mail set sent_at=now() where id=p_id;
$$;
revoke all on function public.claim_waitlist_mail(), public.finish_waitlist_mail(bigint) from public, anon, authenticated;
grant execute on function public.claim_waitlist_mail(), public.finish_waitlist_mail(bigint) to service_role;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('palyapont-waitlist','* * * * *','select private.run_waitlist_jobs()');
  end if;
end $$;
