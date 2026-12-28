-- Serialize privileged family mutations and membership revocation on the same row.
-- Never take code/task locks before this family lock; deny after waiting.
create function private.lock_guardian_family(p_family_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare still_authorized boolean;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return false; end if;
  perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
  if not found then return false; end if;
  -- A separate SQL statement in this VOLATILE function sees the committed
  -- membership change after the lock wait at READ COMMITTED.
  select coalesce(private.is_active_guardian(p_family_id),false) into still_authorized;
  return still_authorized;
end $$;
revoke execute on function private.lock_guardian_family(uuid) from public,anon,authenticated;

create or replace function public.create_child(p_family_id uuid,p_display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare child_id uuid;
begin
  if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
  if p_display_name is null or length(btrim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
  insert into public.profiles(kind,display_name,child_family_id) values('child',btrim(p_display_name),p_family_id) returning id into child_id;
  -- B10 wallet/default migrations must initialize existing children and extend this transaction.
  return private.ok(private.child_summary(child_id));
end $$;

create or replace function public.generate_pairing_code(p_child_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.profiles%rowtype; pairing_id uuid; code text; expiry timestamptz; ts timestamptz;
begin
  select * into target from public.profiles where id=p_child_id and kind='child' and archived_at is null;
  if target.id is null or not private.lock_guardian_family(target.child_family_id) then return private.err('forbidden'); end if;
  -- Serialize issuers without blocking the consumer's FK KEY SHARE on the child.
  select * into target from public.profiles where id=p_child_id and kind='child' and archived_at is null for no key update;
  if target.id is null or not coalesce(private.is_active_guardian(target.child_family_id),false) then return private.err('forbidden'); end if;
  if not private.take_pairing_attempt('generate') then return private.err('rate_limited'); end if;
  ts:=clock_timestamp();
  select ts+ttl into expiry from private.pairing_policy where singleton;
  update private.child_pairing_codes set revoked_at=ts
  where child_profile_id=target.id and consumed_at is null and revoked_at is null;
  for attempt in 1..10 loop
    code:=private.random_code();
    insert into private.child_pairing_codes(child_profile_id,created_by,code_verifier,created_at,expires_at)
      values(target.id,private.active_profile(),private.code_verifier(code),ts,expiry)
      on conflict(code_verifier) do nothing returning id into pairing_id;
    if pairing_id is not null then
      return private.ok(jsonb_build_object('id',pairing_id,'code',code,'expiresAt',expiry));
    end if;
  end loop;
  return private.err('unavailable');
end $$;

create or replace function public.pair_child_device(p_code text,p_device_label text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pair private.child_pairing_codes%rowtype; fam uuid;
begin
  if private.identity_kind() is distinct from 'child' then return private.err('unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from private.profile_access a where a.auth_user_id=auth.uid()) then return private.err('invalid_state'); end if;
  if p_code is null or p_code !~ '^[0-9]{8}$' or
     (p_device_label is not null and length(btrim(p_device_label)) not between 1 and 80) then
    if not private.take_pairing_attempt('consume') then return private.err('rate_limited'); end if;
    return private.err('invalid_code');
  end if;
  -- Resolve the family without a code lock. All family mutations take family
  -- before code; acquire the rate row after family for known codes.
  select p.child_family_id into fam from private.child_pairing_codes c join public.profiles p on p.id=c.child_profile_id
    where c.code_verifier=private.code_verifier(p_code);
  if fam is not null then
    perform 1 from public.families where id=fam and archived_at is null for no key update;
    if not found then fam:=null; end if;
  end if;
  if not private.take_pairing_attempt('consume') then return private.err('rate_limited'); end if;
  if fam is null then return private.err('invalid_code'); end if;
  if private.identity_kind() is distinct from 'child' then return private.err('unauthorized'); end if;
  select * into pair from private.child_pairing_codes c where c.code_verifier=private.code_verifier(p_code) for update;
  if pair.id is null or pair.consumed_at is not null or pair.revoked_at is not null or pair.expires_at<=clock_timestamp() or
    not exists(select 1 from public.profiles child join public.families f on f.id=child.child_family_id
      join public.family_memberships m on m.family_id=f.id
      join public.profiles guardian on guardian.id=m.guardian_profile_id
      join private.profile_access ga on ga.profile_id=guardian.id and ga.access_kind='guardian_account' and ga.revoked_at is null
      join auth.users gu on gu.id=ga.auth_user_id and gu.email_confirmed_at is not null and not gu.is_anonymous and gu.deleted_at is null
      where child.id=pair.child_profile_id and child.kind='child' and child.archived_at is null and f.archived_at is null
        and guardian.id=pair.created_by and guardian.kind='guardian' and guardian.archived_at is null and m.revoked_at is null)
    then return private.err('invalid_code'); end if;
  insert into private.profile_access(auth_user_id,profile_id,access_kind,device_label)
    values(auth.uid(),pair.child_profile_id,'child_device',btrim(p_device_label));
  update private.child_pairing_codes set consumed_at=clock_timestamp(),consumed_by_auth_user_id=auth.uid() where id=pair.id;
  return public.access_context();
end $$;

create or replace function public.revoke_profile_access(p_access_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.profile_access%rowtype; fam uuid;
begin
  select * into target from private.profile_access where id=p_access_id and access_kind='child_device';
  select child_family_id into fam from public.profiles where id=target.profile_id and kind='child';
  if not private.lock_guardian_family(fam) then return private.err('forbidden'); end if;
  update private.profile_access set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=target.id;
  return private.ok(null);
end $$;

create or replace function public.revoke_pairing_code(p_code_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.child_pairing_codes%rowtype; fam uuid;
begin
  select * into target from private.child_pairing_codes where id=p_code_id;
  select child_family_id into fam from public.profiles where id=target.child_profile_id and kind='child';
  if not private.lock_guardian_family(fam) then return private.err('forbidden'); end if;
  update private.child_pairing_codes set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=target.id and consumed_at is null;
  return private.ok(null);
end $$;
