-- B05 guardian invites; server-only token issue, same-family equality, local policy.
create table private.family_invitation_policy (
  singleton boolean primary key default true check(singleton),
  ttl interval not null check(ttl>interval '0' and ttl<=interval '7 days'),
  send_window interval not null check(send_window>interval '0'),
  send_limit int not null check(send_limit between 1 and 100)
);
insert into private.family_invitation_policy(ttl,send_window,send_limit) values(interval '48 hours',interval '1 hour',5);
create table private.family_invitation_secret(singleton boolean primary key default true check(singleton),secret bytea not null check(octet_length(secret)=32));
insert into private.family_invitation_secret(secret) values(extensions.gen_random_bytes(32));
create table private.family_invitations(
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  invited_by uuid not null references public.profiles(id),
  email_normalized text not null check(length(email_normalized) between 3 and 254),
  token_verifier bytea not null unique,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id),
  revoked_at timestamptz,
  delivery_status text not null default 'pending' check(delivery_status in ('pending','sent','failed')),
  delivery_attempt uuid not null default gen_random_uuid(),
  check(expires_at>created_at),
  check((accepted_at is null)=(accepted_by is null)),
  check(accepted_at is null or revoked_at is null)
);
create unique index family_invitation_one_pending on private.family_invitations(family_id,email_normalized)
  where accepted_at is null and revoked_at is null;
create table private.family_invitation_audit(
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id),
  actor_profile_id uuid not null references public.profiles(id),
  invitation_id uuid references private.family_invitations(id),
  membership_id uuid references public.family_memberships(id),
  action text not null check(action in ('issued','resent','accepted','revoked','membership_revoked','delivery_sent','delivery_failed')),
  created_at timestamptz not null default clock_timestamp()
);
create index family_invitation_audit_send_idx on private.family_invitation_audit(family_id,created_at) where action in ('issued','resent');
alter table private.family_invitation_policy enable row level security;
alter table private.family_invitation_secret enable row level security;
alter table private.family_invitations enable row level security;
alter table private.family_invitation_audit enable row level security;
revoke all on private.family_invitation_policy,private.family_invitation_secret,private.family_invitations,private.family_invitation_audit from public,anon,authenticated;
create function private.invitation_verifier(p_token text) returns bytea
language sql stable security definer set search_path='' as $$
  select extensions.hmac(convert_to(p_token,'UTF8'),secret,'sha256') from private.family_invitation_secret where singleton
$$;
revoke execute on function private.invitation_verifier(text) from public,anon,authenticated;
create function private.invitation_summary(p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',i.id,'email',i.email_normalized,'createdAt',i.created_at,'expiresAt',i.expires_at,
    'status',case when i.accepted_at is not null then 'accepted' when i.revoked_at is not null then 'revoked'
    when i.expires_at<=clock_timestamp() then 'expired' else 'pending' end,'delivery',i.delivery_status)
  from private.family_invitations i where i.id=p_id
$$;
revoke execute on function private.invitation_summary(uuid) from public,anon,authenticated;

-- Verify the actual live guardian account, not merely a surviving membership.
-- This helper is private; caller identity is an additional check for issue/resend.
create function private.invitation_guardian_active(p_family_id uuid,p_profile_id uuid,p_auth_id uuid default null) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.family_memberships m
    join public.profiles p on p.id=m.guardian_profile_id
    join private.profile_access a on a.profile_id=p.id and a.access_kind='guardian_account' and a.revoked_at is null
    join auth.users u on u.id=a.auth_user_id and not u.is_anonymous and u.deleted_at is null and u.email_confirmed_at is not null and u.email is not null
    where m.family_id=p_family_id and m.guardian_profile_id=p_profile_id and m.revoked_at is null
      and p.kind='guardian' and p.archived_at is null and (p_auth_id is null or u.id=p_auth_id))
$$;
revoke execute on function private.invitation_guardian_active(uuid,uuid,uuid) from public,anon,authenticated;

-- The Edge validates the caller using Auth.getUser. Only service_role can issue,
-- and DB independently checks the verified actor and current family membership.
-- Token returned solely to the Edge for delivery, never from authenticated RPC.
create function public.issue_guardian_invitation(p_actor_auth_id uuid,p_family_id uuid,p_email text,p_invitation_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; target private.family_invitations%rowtype; policy private.family_invitation_policy%rowtype;
  new_token text; new_attempt uuid; email_value text; ts timestamptz:=clock_timestamp();
begin
  select p.id into actor from auth.users u join private.profile_access a on a.auth_user_id=u.id
  join public.profiles p on p.id=a.profile_id where u.id=p_actor_auth_id and u.email_confirmed_at is not null
  and not u.is_anonymous and u.deleted_at is null and a.access_kind='guardian_account' and a.revoked_at is null and p.kind='guardian' and p.archived_at is null;
  if actor is null or not exists(select 1 from public.family_memberships m where m.family_id=p_family_id and m.guardian_profile_id=actor and m.revoked_at is null) then return private.err('forbidden'); end if;
  perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
  if not found or not private.invitation_guardian_active(p_family_id,actor,p_actor_auth_id) then return private.err('forbidden'); end if;
  select * into policy from private.family_invitation_policy where singleton;
  if (select count(*) from private.family_invitation_audit where family_id=p_family_id and action in ('issued','resent') and created_at>ts-policy.send_window)>=policy.send_limit
    then return private.err('rate_limited'); end if;
  email_value:=lower(btrim(p_email));
  if p_invitation_id is not null then
    select * into target from private.family_invitations where id=p_invitation_id and family_id=p_family_id for update;
    if target.id is null or target.accepted_at is not null or target.revoked_at is not null then return private.err('invalid_state'); end if;
    email_value:=target.email_normalized;
  else
    if email_value is null or length(email_value)>254 or email_value !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then return private.err('validation_error'); end if;
    if exists(select 1 from private.family_invitations where family_id=p_family_id and email_normalized=email_value and accepted_at is null and revoked_at is null)
      then return private.err('conflict'); end if;
  end if;
  if exists(select 1 from public.family_memberships m join private.profile_access a on a.profile_id=m.guardian_profile_id
    join auth.users u on u.id=a.auth_user_id where m.family_id=p_family_id and m.revoked_at is null and a.revoked_at is null
    and lower(btrim(u.email))=email_value) then return private.err('conflict'); end if;
  new_token:=encode(extensions.gen_random_bytes(32),'hex'); new_attempt:=gen_random_uuid();
  if p_invitation_id is null then
    insert into private.family_invitations(family_id,invited_by,email_normalized,token_verifier,created_at,expires_at,delivery_attempt)
      values(p_family_id,actor,email_value,private.invitation_verifier(new_token),ts,ts+policy.ttl,new_attempt) returning * into target;
  else
    update private.family_invitations set token_verifier=private.invitation_verifier(new_token),expires_at=ts+policy.ttl,
      delivery_attempt=new_attempt,delivery_status='pending',invited_by=actor where id=target.id returning * into target;
  end if;
  insert into private.family_invitation_audit(family_id,actor_profile_id,invitation_id,action)
    values(p_family_id,actor,target.id,case when p_invitation_id is null then 'issued' else 'resent' end);
  return private.ok(jsonb_build_object('invitation',private.invitation_summary(target.id),'token',new_token,'attemptId',new_attempt));
end $$;
create function public.record_guardian_invitation_delivery(p_invitation_id uuid,p_attempt_id uuid,p_sent boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target private.family_invitations%rowtype;
begin
  update private.family_invitations set delivery_status=case when p_sent then 'sent' else 'failed' end
    where id=p_invitation_id and delivery_attempt=p_attempt_id and delivery_status='pending' returning * into target;
  if target.id is null then return private.err('invalid_state'); end if;
  insert into private.family_invitation_audit(family_id,actor_profile_id,invitation_id,action)
    values(target.family_id,target.invited_by,target.id,case when p_sent then 'delivery_sent' else 'delivery_failed' end);
  return private.ok(private.invitation_summary(target.id));
end $$;

create function public.list_guardian_invites(p_family_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare invitations jsonb; members jsonb;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  select coalesce(jsonb_agg(private.invitation_summary(i.id) order by i.created_at desc,i.id),'[]'::jsonb) into invitations
    from private.family_invitations i where i.family_id=p_family_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'profileId',p.id,'displayName',p.display_name,'isSelf',p.id=private.active_profile()) order by m.created_at,m.id),'[]'::jsonb) into members
    from public.family_memberships m join public.profiles p on p.id=m.guardian_profile_id where m.family_id=p_family_id and m.revoked_at is null and p.archived_at is null;
  return private.ok(jsonb_build_object('invitations',invitations,'members',members));
end $$;
create function public.revoke_guardian_invitation(p_family_id uuid,p_invitation_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.family_invitations%rowtype;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  update private.family_invitations set revoked_at=clock_timestamp() where id=p_invitation_id and family_id=p_family_id and accepted_at is null and revoked_at is null returning * into target;
  if target.id is null then return private.err('invalid_state'); end if;
  insert into private.family_invitation_audit(family_id,actor_profile_id,invitation_id,action) values(p_family_id,private.active_profile(),target.id,'revoked');
  return private.ok(null);
end $$;
create function public.accept_guardian_invitation(p_token text,p_display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.family_invitations%rowtype; actor uuid; email_value text; membership uuid;
begin
  if private.identity_kind() is distinct from 'guardian' then return private.err('unauthorized'); end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return private.err('invalid_code'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select lower(btrim(email)) into email_value from auth.users where id=auth.uid() and email_confirmed_at is not null and not is_anonymous and deleted_at is null;
  select * into target from private.family_invitations where token_verifier=private.invitation_verifier(p_token);
  if target.id is null or target.email_normalized is distinct from email_value then return private.err('invalid_code'); end if;
  perform 1 from public.families where id=target.family_id and archived_at is null for no key update;
  if not found then return private.err('invalid_code'); end if;
  select * into target from private.family_invitations where token_verifier=private.invitation_verifier(p_token) for update;
  -- The verified recipient may have changed while waiting for the family lock.
  select lower(btrim(email)) into email_value from auth.users where id=auth.uid() and email_confirmed_at is not null and not is_anonymous and deleted_at is null;
  if target.id is null or target.email_normalized is distinct from email_value or target.accepted_at is not null or target.revoked_at is not null
    or target.expires_at<=clock_timestamp() or not private.invitation_guardian_active(target.family_id,target.invited_by)
    then return private.err('invalid_code'); end if;
  actor:=private.active_profile();
  if actor is null then
    if exists(select 1 from private.profile_access where auth_user_id=auth.uid()) then return private.err('invalid_state'); end if;
    if p_display_name is null or length(btrim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
    insert into public.profiles(kind,display_name) values('guardian',btrim(p_display_name)) returning id into actor;
    insert into private.profile_access(auth_user_id,profile_id,access_kind) values(auth.uid(),actor,'guardian_account');
  end if;
  insert into public.family_memberships(family_id,guardian_profile_id) values(target.family_id,actor)
    on conflict(family_id,guardian_profile_id) do update set revoked_at=null returning id into membership;
  update private.family_invitations set accepted_at=clock_timestamp(),accepted_by=actor where id=target.id;
  insert into private.family_invitation_audit(family_id,actor_profile_id,invitation_id,membership_id,action)
    values(target.family_id,actor,target.id,membership,'accepted');
  return public.access_context();
end $$;

create function public.revoke_guardian_membership(p_family_id uuid,p_membership_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; target public.family_memberships%rowtype;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  actor:=private.active_profile();
  select * into target from public.family_memberships where id=p_membership_id and family_id=p_family_id and revoked_at is null;
  if target.id is null then return private.err('invalid_state'); end if;
  if (select count(*) from public.family_memberships m join public.profiles p on p.id=m.guardian_profile_id
    join private.profile_access a on a.profile_id=p.id and a.revoked_at is null and a.access_kind='guardian_account'
    join auth.users u on u.id=a.auth_user_id and u.deleted_at is null and u.email_confirmed_at is not null
    where m.family_id=p_family_id and m.revoked_at is null and p.archived_at is null and m.id<>target.id)=0 then return private.err('invalid_state'); end if;
  update public.family_memberships set revoked_at=clock_timestamp() where id=target.id;
  update private.family_invitations set revoked_at=clock_timestamp() where family_id=p_family_id and invited_by=target.guardian_profile_id and accepted_at is null and revoked_at is null;
  insert into private.family_invitation_audit(family_id,actor_profile_id,membership_id,action) values(p_family_id,actor,target.id,'membership_revoked');
  return private.ok(null);
end $$;

revoke execute on function public.issue_guardian_invitation(uuid,uuid,text,uuid),public.record_guardian_invitation_delivery(uuid,uuid,boolean),
 public.list_guardian_invites(uuid),public.revoke_guardian_invitation(uuid,uuid),public.accept_guardian_invitation(text,text),public.revoke_guardian_membership(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.issue_guardian_invitation(uuid,uuid,text,uuid),public.record_guardian_invitation_delivery(uuid,uuid,boolean) to service_role;
grant execute on function public.list_guardian_invites(uuid),public.revoke_guardian_invitation(uuid,uuid),public.accept_guardian_invitation(text,text),public.revoke_guardian_membership(uuid,uuid) to authenticated;
