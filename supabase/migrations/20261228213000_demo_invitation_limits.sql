-- Restricted academic demo only. Existing general family5/hour invitation
-- behavior and real local Mailpit flows remain unchanged when unrestricted.
-- No account, sender, recipient address or delivery is provisioned here.
create table private.demo_invitation_accounts (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  enrolled_at timestamptz not null default clock_timestamp()
);
alter table private.demo_invitation_accounts enable row level security;
revoke all on private.demo_invitation_accounts from public,anon,authenticated,service_role,supabase_auth_admin;
comment on table private.demo_invitation_accounts is
  'Operator-enrolled, confirmed synthetic demo accounts allowed to issue or receive invitations; no automatic enrollment.';
-- Bounded rolling-window scan for cross-family/recipient/project counters.
create index family_invitation_audit_demo_window_idx on private.family_invitation_audit(created_at,invitation_id)
  where action in ('issued','resent');

create or replace function public.issue_guardian_invitation(p_actor_auth_id uuid,p_family_id uuid,p_email text,p_invitation_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid; target private.family_invitations%rowtype; policy private.family_invitation_policy%rowtype;
  new_token text; new_attempt uuid; email_value text; issuer_ok boolean; restricted_demo boolean; ts timestamptz;
begin
  select p.id into actor from auth.users u join private.profile_access a on a.auth_user_id=u.id
  join public.profiles p on p.id=a.profile_id where u.id=p_actor_auth_id and u.email_confirmed_at is not null
  and not u.is_anonymous and u.deleted_at is null and a.access_kind='guardian_account' and a.revoked_at is null and p.kind='guardian' and p.archived_at is null;
  if actor is null or not exists(select 1 from public.family_memberships m where m.family_id=p_family_id and m.guardian_profile_id=actor and m.revoked_at is null) then return private.err('forbidden'); end if;
  perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
  if not found then return private.err('forbidden'); end if;
  select private.invitation_guardian_active(p_family_id,actor,p_actor_auth_id) into issuer_ok;
  if not issuer_ok then return private.err('forbidden'); end if;
  -- Keep the global demo flag stable through this transaction. Lock order:
  -- family -> demo policy (shared) -> invitation policy (exclusive in demo).
  -- No client can toggle the mode or grant itself invitation participation.
  select restricted into restricted_demo from private.demo_auth_policy where singleton for share;
  if not found then return private.err('unavailable'); end if;
  if restricted_demo then
    if not exists(select 1 from private.demo_invitation_accounts a
      join private.demo_auth_origins o on o.auth_user_id=a.auth_user_id and o.origin='guardian'
      where a.auth_user_id=p_actor_auth_id) then return private.err('forbidden'); end if;
    -- Serialize attempt reservations across families and recipients. The same
    -- singleton already supplies the local family hourly policy.
    select * into policy from private.family_invitation_policy where singleton for update;
  else
    select * into policy from private.family_invitation_policy where singleton;
  end if;
  if not found then return private.err('unavailable'); end if;
  ts:=clock_timestamp();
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
  if restricted_demo then
    -- The operator enrolls only explicitly approved synthetic accounts. An
    -- email string, even a syntactically valid one, grants no send permission.
    if (select count(*) from private.demo_invitation_accounts a
      join private.demo_auth_origins o on o.auth_user_id=a.auth_user_id and o.origin='guardian'
      join auth.users u on u.id=a.auth_user_id and not u.is_anonymous and u.deleted_at is null
        and u.email_confirmed_at is not null
      where lower(btrim(u.email))=email_value)<>1 then return private.err('forbidden'); end if;
    -- Count reservations, not successful deliveries. Failed/uncertain provider
    -- calls and resends spend the same rolling budget; no extra actor cap.
    -- All checks and insertion happen under the global policy row lock.
    if (select count(*) filter(where a.family_id=p_family_id)>=3
        or count(*) filter(where i.email_normalized=email_value)>=2
        or count(*)>=10
      from private.family_invitation_audit a
      left join private.family_invitations i on i.id=a.invitation_id
      where a.action in ('issued','resent') and a.created_at>ts-interval '24 hours')
      then return private.err('rate_limited'); end if;
  end if;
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
revoke execute on function public.issue_guardian_invitation(uuid,uuid,text,uuid) from public,anon,authenticated,supabase_auth_admin;
grant execute on function public.issue_guardian_invitation(uuid,uuid,text,uuid) to service_role;
