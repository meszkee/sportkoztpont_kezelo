-- US-13. Account status never deletes a profile or its audit history.
alter table public.profiles add column block_reason text
  check (block_reason is null or (role = 'player' and not is_active
    and length(btrim(block_reason)) between 1 and 500));

-- Clients can only update their own location consent. Account status, role,
-- identity and the points balance are maintained by privileged functions.
revoke insert, update, delete on public.profiles from public, anon, authenticated;
grant update (gdpr_location_accepted_at) on public.profiles to authenticated;
drop policy if exists profiles_update_own_or_manager on public.profiles;
create policy profiles_update_consent on public.profiles for update to authenticated
  using (id = auth.uid() and is_active)
  with check (id = auth.uid() and is_active);

-- Only the Admin API can set raw_app_meta_data. Self-service metadata never
-- determines role. Re-check the requesting manager inside the Auth transaction.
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
    -- Staff sign-in is by email only. Reserve a namespace outside the phone lookup.
    insert into public.profiles (id, name, email, phone, phone_normalized, role)
      values (new.id, display_name, lower(new.email), '', 'staff:' || new.id, staff_role);
    return new;
  end if;

  phone_number := btrim(new.raw_user_meta_data ->> 'phone');
  normalized := regexp_replace(phone_number, '[^0-9]', '', 'g');
  if normalized like '0036%' then
    normalized := substr(normalized, 3);
  elsif normalized like '06%' and length(normalized) >= 10 then
    normalized := '36' || substr(normalized, 3);
  end if;
  if normalized is null or length(normalized) not between 9 and 15 then
    raise exception 'Érvénytelen telefonszám.';
  end if;
  insert into public.profiles (id, name, email, phone, phone_normalized, role, reliability_points)
    values (new.id, display_name, lower(new.email), phone_number, normalized, 'player', 100);
  insert into public.point_events (user_id, delta, reason)
    values (new.id, 100, 'Kezdő megbízhatósági egyenleg (új regisztráció)');
  insert into public.notifications (user_id, title, message, type)
    values (new.id, 'Üdvözlünk a PályaPontban!', 'A fiókod aktív, 100 megbízhatósági ponttal indulsz.', 'success');
  return new;
end;
$$;

create function public.manager_accounts(p_search text default '', p_offset int default 0)
returns table(id uuid, name text, email text, role text, "reliabilityPoints" integer,
  "isActive" boolean, "blockReason" text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.current_user_role() is distinct from 'manager' then
    raise exception 'Aktív vezetői fiók szükséges.';
  end if;
  return query
    select p.id, p.name, p.email, p.role, p.reliability_points, p.is_active, p.block_reason
    from public.profiles p
    where strpos(lower(p.name || ' ' || p.email), lower(btrim(coalesce(p_search, '')))) > 0
    order by lower(p.name), p.id
    limit 21 offset greatest(0, p_offset);
end;
$$;

create function public.set_account_status(p_user uuid, p_active boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target_role text;
  reason text;
begin
  if p_user = auth.uid() or p_active is null then raise exception 'Érvénytelen módosítás.'; end if;
  -- Lock both rows consistently so two managers cannot disable each other simultaneously.
  perform id from public.profiles where id in (auth.uid(), p_user) order by id for update;
  if private.current_user_role() is distinct from 'manager' then
    raise exception 'Aktív vezetői fiók szükséges.';
  end if;
  select role into target_role from public.profiles where id = p_user;
  if not found then raise exception 'A fiók nem található.'; end if;
  if target_role = 'player' and not p_active then
    reason := regexp_replace(coalesce(p_reason, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if length(reason) not between 1 and 500 then
      raise exception 'A letiltás indoklása kötelező (legfeljebb 500 karakter).';
    end if;
  end if;
  update public.profiles set is_active = p_active, block_reason = reason where id = p_user;
end;
$$;

-- Covers booking RPCs, telephone bookings for registered players and new
-- waitlist allocations. A telephone guest has no profile to check.
create function private.require_active_booking_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.user_id is not null and new.status = 'active' then
    perform 1 from public.profiles where id = new.user_id and is_active for share;
    if not found then raise exception 'Letiltott fiókkal nem lehet foglalni.'; end if;
  end if;
  return new;
end;
$$;
create trigger require_active_booking_owner before insert or update of user_id, status
  on public.bookings for each row execute function private.require_active_booking_owner();

revoke all on function public.manager_accounts(text,integer), public.set_account_status(uuid,boolean,text) from public, anon;
grant execute on function public.manager_accounts(text,integer), public.set_account_status(uuid,boolean,text) to authenticated;
