-- B04 local identity/family slice. No B05 invitation or subsequent domain tables.
-- Values in private.pairing_policy are implementation defaults for local validation;
-- demo activation requires reviewed abuse/rate policy and verified auth settings.
create extension if not exists pgcrypto with schema extensions;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  timezone text not null,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('guardian','child')),
  display_name text not null check (length(btrim(display_name)) between 1 and 100),
  avatar_key text,
  child_family_id uuid references public.families(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique(id,kind),
  check ((kind='child' and child_family_id is not null) or (kind='guardian' and child_family_id is null))
);
create table public.family_memberships (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  guardian_profile_id uuid not null,
  guardian_kind text generated always as ('guardian'::text) stored,
  foreign key(guardian_profile_id,guardian_kind) references public.profiles(id,kind),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique(family_id,guardian_profile_id)
);
create table private.profile_access (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  profile_id uuid not null,
  access_kind text not null check (access_kind in ('guardian_account','child_device')),
  profile_kind text generated always as (case when access_kind='guardian_account' then 'guardian'::text else 'child'::text end) stored,
  foreign key(profile_id,profile_kind) references public.profiles(id,kind),
  device_label text check (device_label is null or length(btrim(device_label)) between 1 and 80),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create unique index one_active_guardian_auth_per_profile
  on private.profile_access(profile_id) where access_kind='guardian_account' and revoked_at is null;
create table private.child_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  child_profile_id uuid not null,
  created_by uuid not null,
  child_kind text generated always as ('child'::text) stored,
  creator_kind text generated always as ('guardian'::text) stored,
  foreign key(child_profile_id,child_kind) references public.profiles(id,kind),
  foreign key(created_by,creator_kind) references public.profiles(id,kind),
  code_verifier bytea not null unique,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by_auth_user_id uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  check(expires_at>created_at)
);
create index children_family_idx on public.profiles(child_family_id) where archived_at is null;
create index membership_guardian_idx on public.family_memberships(guardian_profile_id) where revoked_at is null;
create index access_profile_idx on private.profile_access(profile_id);
create index pairing_child_idx on private.child_pairing_codes(child_profile_id);

-- Server-generated HMAC key; only the DB owner/privileged server can access it.
create table private.pairing_secret (
  singleton boolean primary key default true check(singleton),
  secret bytea not null check(octet_length(secret)=32)
);
insert into private.pairing_secret(secret) values(extensions.gen_random_bytes(32));
create table private.pairing_policy (
  singleton boolean primary key default true check(singleton),
  ttl interval not null check(ttl>interval '0' and ttl<=interval '30 minutes'),
  attempt_window interval not null check(attempt_window>interval '0'),
  identity_limit integer not null check(identity_limit between 1 and 50),
  service_limit integer not null check(service_limit>=identity_limit)
);
insert into private.pairing_policy(ttl,attempt_window,identity_limit,service_limit)
values (interval '10 minutes',interval '10 minutes',5,100);
create table private.pairing_attempts (
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  operation text not null check(operation in ('generate','consume')),
  window_started timestamptz not null,
  attempts integer not null check(attempts>=1),
  primary key(auth_user_id,operation)
);
create table private.pairing_service_attempts (
  operation text primary key check(operation in ('generate','consume')),
  window_started timestamptz not null,
  attempts integer not null check(attempts>=1)
);

alter table public.families enable row level security;
alter table public.profiles enable row level security;
alter table public.family_memberships enable row level security;
alter table private.profile_access enable row level security;
alter table private.child_pairing_codes enable row level security;
alter table private.pairing_secret enable row level security;
alter table private.pairing_policy enable row level security;
alter table private.pairing_attempts enable row level security;
alter table private.pairing_service_attempts enable row level security;
revoke all on public.families,public.profiles,public.family_memberships from public,anon,authenticated;
revoke all on private.profile_access,private.child_pairing_codes,private.pairing_secret,
  private.pairing_policy,private.pairing_attempts,private.pairing_service_attempts from public,anon,authenticated;
grant select on public.families,public.profiles,public.family_memberships to authenticated;

-- Derive identity from verified Auth record, not client-provided role or profile IDs.
create function private.identity_kind() returns text language sql stable security definer set search_path='' as $$
  select case when u.is_anonymous then 'child'
              when u.email is not null and u.email_confirmed_at is not null then 'guardian'
              else null end
  from auth.users u where u.id=auth.uid() and u.deleted_at is null
$$;
create function private.active_profile() returns uuid language sql stable security definer set search_path='' as $$
  select p.id
  from private.profile_access a join public.profiles p on p.id=a.profile_id
  where a.auth_user_id=auth.uid() and a.revoked_at is null and p.archived_at is null
    and ((a.access_kind='guardian_account' and p.kind='guardian' and private.identity_kind()='guardian')
      or (a.access_kind='child_device' and p.kind='child' and private.identity_kind()='child'
        and exists(select 1 from public.families f where f.id=p.child_family_id and f.archived_at is null)))
$$;
create function private.is_active_guardian(p_family_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select private.identity_kind()='guardian' and exists (
    select 1 from public.family_memberships m join public.families f on f.id=m.family_id
    where m.guardian_profile_id=private.active_profile() and m.family_id=p_family_id
      and m.revoked_at is null and f.archived_at is null)
$$;
create function private.can_access_child(p_child_id uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join public.families f on f.id=p.child_family_id
    where p.id=p_child_id and p.kind='child' and p.archived_at is null and f.archived_at is null
      and (p.id=private.active_profile() or private.is_active_guardian(p.child_family_id)))
$$;
revoke execute on function private.identity_kind(),private.active_profile(),private.is_active_guardian(uuid),private.can_access_child(uuid) from public,anon,authenticated;
-- Stored RLS policy expressions may invoke only these predicates; private schema itself remains inaccessible.
grant execute on function private.active_profile(),private.is_active_guardian(uuid),private.can_access_child(uuid) to authenticated;
create policy families_guardian_select on public.families for select to authenticated using (private.is_active_guardian(id));
create policy profiles_scope_select on public.profiles for select to authenticated using (
  (kind='guardian' and id=private.active_profile() and exists(
    select 1 from public.family_memberships m where m.guardian_profile_id=profiles.id and m.revoked_at is null))
  or (kind='child' and private.can_access_child(id)));
create policy memberships_guardian_select on public.family_memberships for select to authenticated using (private.is_active_guardian(family_id));

create function private.ok(p_data jsonb) returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('ok',true,'data',p_data)
$$;
create function private.err(p_code text) returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('ok',false,'error',p_code)
$$;
create function private.child_summary(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',p.id,'displayName',p.display_name,'avatarKey',p.avatar_key)
  from public.profiles p where p.id=p_id and p.kind='child'
$$;
revoke execute on function private.ok(jsonb),private.err(text),private.child_summary(uuid) from public,anon,authenticated;

-- Private helper for rate limit. Return, rather than raising, so failed attempts commit.
create function private.take_pairing_attempt(p_operation text) returns boolean language plpgsql security definer set search_path='' as $$
declare
  policy private.pairing_policy%rowtype;
  at_time timestamptz := clock_timestamp();
  identity_count integer;
  service_count integer;
begin
  select * into strict policy from private.pairing_policy where singleton;
  insert into private.pairing_attempts(auth_user_id,operation,window_started,attempts)
    values(auth.uid(),p_operation,at_time,1)
    on conflict(auth_user_id,operation) do update set
      window_started=case when private.pairing_attempts.window_started+policy.attempt_window<=at_time then at_time else private.pairing_attempts.window_started end,
      attempts=case when private.pairing_attempts.window_started+policy.attempt_window<=at_time then 1
        else least(private.pairing_attempts.attempts+1,policy.identity_limit+1) end
    returning attempts into identity_count;
  if identity_count>policy.identity_limit then return false; end if;
  insert into private.pairing_service_attempts(operation,window_started,attempts)
    values(p_operation,at_time,1)
    on conflict(operation) do update set
      window_started=case when private.pairing_service_attempts.window_started+policy.attempt_window<=at_time then at_time else private.pairing_service_attempts.window_started end,
      attempts=case when private.pairing_service_attempts.window_started+policy.attempt_window<=at_time then 1
        else least(private.pairing_service_attempts.attempts+1,policy.service_limit+1) end
    returning attempts into service_count;
  return service_count<=policy.service_limit;
end $$;
create function private.code_verifier(p_code text) returns bytea language sql stable security definer set search_path='' as $$
  select extensions.hmac(convert_to(p_code,'UTF8'),s.secret,'sha256') from private.pairing_secret s where singleton
$$;
create function private.random_code() returns text language plpgsql volatile security definer set search_path='' as $$
declare b bytea; n bigint;
begin
  loop
    b:=extensions.gen_random_bytes(4);
    n:=get_byte(b,0)::bigint*16777216+get_byte(b,1)::bigint*65536+get_byte(b,2)::bigint*256+get_byte(b,3);
    -- rejection sampling avoids modulo bias (42*100,000,000 < 2^32).
    exit when n<4200000000;
  end loop;
  return lpad((n%100000000)::text,8,'0');
end $$;
revoke execute on function private.take_pairing_attempt(text),private.code_verifier(text),private.random_code() from public,anon,authenticated;

create function public.access_context() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  k text:=private.identity_kind();
  actor uuid:=private.active_profile();
  data jsonb;
begin
  if k is null then return private.err('unauthorized'); end if;
  if actor is null then
    if exists(select 1 from private.profile_access a where a.auth_user_id=auth.uid()) then
      return private.ok(jsonb_build_object('kind','revoked'));
    end if;
    return private.ok(jsonb_build_object('kind',case when k='guardian' then 'unbound-guardian' else 'unpaired-child' end));
  end if;
  if k='guardian' then
    select jsonb_build_object('kind','guardian','profile',jsonb_build_object('id',p.id,'displayName',p.display_name),
      'families',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'timezone',f.timezone,
        'children',coalesce((select jsonb_agg(private.child_summary(c.id) order by c.created_at,c.id)
          from public.profiles c where c.kind='child' and c.child_family_id=f.id and c.archived_at is null),'[]'::jsonb))
        order by f.created_at,f.id)
        from public.families f join public.family_memberships m on m.family_id=f.id
        where m.guardian_profile_id=actor and m.revoked_at is null and f.archived_at is null),'[]'::jsonb)
    ) into data from public.profiles p where p.id=actor;
    if jsonb_array_length(data->'families')=0 then return private.ok(jsonb_build_object('kind','revoked')); end if;
  else
    select jsonb_build_object('kind','child','profile',private.child_summary(p.id),
      'family',jsonb_build_object('id',f.id,'name',f.name))
      into data from public.profiles p join public.families f on f.id=p.child_family_id where p.id=actor and f.archived_at is null;
  end if;
  return private.ok(data);
end $$;

create function public.create_family(p_name text,p_guardian_name text,p_timezone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare family_id uuid; profile_id uuid;
begin
  if private.identity_kind() is distinct from 'guardian' then return private.err('unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from private.profile_access a where a.auth_user_id=auth.uid()) then return private.err('conflict'); end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or
    p_guardian_name is null or length(btrim(p_guardian_name)) not between 1 and 100 or
    p_timezone is null or length(p_timezone)>64 or not exists(select 1 from pg_timezone_names where name=p_timezone)
    then return private.err('validation_error'); end if;
  insert into public.families(name,timezone) values(btrim(p_name),p_timezone) returning id into family_id;
  insert into public.profiles(kind,display_name) values('guardian',btrim(p_guardian_name)) returning id into profile_id;
  insert into public.family_memberships(family_id,guardian_profile_id) values(family_id,profile_id);
  insert into private.profile_access(auth_user_id,profile_id,access_kind) values(auth.uid(),profile_id,'guardian_account');
  return public.access_context();
end $$;
create function public.create_child(p_family_id uuid,p_display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare child_id uuid;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  if p_display_name is null or length(btrim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
  insert into public.profiles(kind,display_name,child_family_id) values('child',btrim(p_display_name),p_family_id) returning id into child_id;
  -- B10 wallet/default migrations must initialize existing children and extend this transaction.
  return private.ok(private.child_summary(child_id));
end $$;
create function public.generate_pairing_code(p_child_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target public.profiles%rowtype; pairing_id uuid; code text; expiry timestamptz; ts timestamptz;
begin
  select * into target from public.profiles where id=p_child_id and kind='child' and archived_at is null;
  if target.id is null or not coalesce(private.is_active_guardian(target.child_family_id),false) then return private.err('forbidden'); end if;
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
create function public.pair_child_device(p_code text,p_device_label text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pair private.child_pairing_codes%rowtype;
begin
  if private.identity_kind() is distinct from 'child' then return private.err('unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from private.profile_access a where a.auth_user_id=auth.uid()) then return private.err('invalid_state'); end if;
  if not private.take_pairing_attempt('consume') then return private.err('rate_limited'); end if;
  if p_code is null or p_code !~ '^[0-9]{8}$' or
     (p_device_label is not null and length(btrim(p_device_label)) not between 1 and 80)
    then return private.err('invalid_code'); end if;
  select * into pair from private.child_pairing_codes c where c.code_verifier=private.code_verifier(p_code) for update;
  if pair.id is null or pair.consumed_at is not null or pair.revoked_at is not null or pair.expires_at<=clock_timestamp() or
    not exists(select 1 from public.profiles child join public.families f on f.id=child.child_family_id
      join public.family_memberships m on m.family_id=f.id
      join public.profiles guardian on guardian.id=m.guardian_profile_id
      where child.id=pair.child_profile_id and child.kind='child' and child.archived_at is null and f.archived_at is null
        and guardian.id=pair.created_by and guardian.kind='guardian' and guardian.archived_at is null and m.revoked_at is null)
    then return private.err('invalid_code'); end if;
  insert into private.profile_access(auth_user_id,profile_id,access_kind,device_label)
    values(auth.uid(),pair.child_profile_id,'child_device',btrim(p_device_label));
  update private.child_pairing_codes set consumed_at=clock_timestamp(),consumed_by_auth_user_id=auth.uid() where id=pair.id;
  return public.access_context();
end $$;
create function public.list_child_devices(p_child_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare fam uuid; data jsonb;
begin
  select child_family_id into fam from public.profiles where id=p_child_id and kind='child' and archived_at is null;
  if not coalesce(private.is_active_guardian(fam),false) then return private.err('forbidden'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'label',a.device_label,'createdAt',a.created_at,'revokedAt',a.revoked_at)
    order by a.created_at,a.id),'[]'::jsonb) into data
  from private.profile_access a where a.profile_id=p_child_id and a.access_kind='child_device';
  return private.ok(data);
end $$;
create function public.revoke_profile_access(p_access_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.profile_access%rowtype; fam uuid;
begin
  select * into target from private.profile_access where id=p_access_id and access_kind='child_device';
  select child_family_id into fam from public.profiles where id=target.profile_id and kind='child';
  if not coalesce(private.is_active_guardian(fam),false) then return private.err('forbidden'); end if;
  update private.profile_access set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=target.id;
  return private.ok(null);
end $$;
create function public.revoke_pairing_code(p_code_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.child_pairing_codes%rowtype; fam uuid;
begin
  select * into target from private.child_pairing_codes where id=p_code_id;
  select child_family_id into fam from public.profiles where id=target.child_profile_id and kind='child';
  if not coalesce(private.is_active_guardian(fam),false) then return private.err('forbidden'); end if;
  update private.child_pairing_codes set revoked_at=coalesce(revoked_at,clock_timestamp()) where id=target.id and consumed_at is null;
  return private.ok(null);
end $$;

revoke execute on function public.access_context(),public.create_family(text,text,text),public.create_child(uuid,text),
  public.generate_pairing_code(uuid),public.pair_child_device(text,text),public.list_child_devices(uuid),
  public.revoke_profile_access(uuid),public.revoke_pairing_code(uuid) from public,anon,authenticated;
grant execute on function public.access_context(),public.create_family(text,text,text),public.create_child(uuid,text),
  public.generate_pairing_code(uuid),public.pair_child_device(text,text),public.list_child_devices(uuid),
  public.revoke_profile_access(uuid),public.revoke_pairing_code(uuid) to authenticated;
