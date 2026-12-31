-- Demo signup isolation; no external service or client-provided roles/codes.
-- Hosted global signup stays disabled until this hook and scope are verified.
create table private.demo_auth_policy (
 singleton boolean primary key default true check(singleton),
 restricted boolean not null default true,
 anonymous_window interval not null default interval '10 minutes' check(anonymous_window>interval '0'),
 anonymous_limit integer not null default 30 check(anonymous_limit between 1 and 100)
);
insert into private.demo_auth_policy(singleton) values(true);
-- Before-user-created runs before auth.users INSERT. No FK at this point;
-- any orphan marker is inert without a matching live auth.users identity.
create table private.demo_auth_origins (
 auth_user_id uuid primary key,
 origin text not null check(origin in ('anonymous','guardian')),
 registered_at timestamptz not null default clock_timestamp()
);
-- Existing live child identities (including permanent identities with an old
-- child-device link) and established, confirmed family guardians.
-- Historical child-device access proves anonymous origin, even when revoked,
-- because pairing required a child identity. It takes precedence over guardian.
-- Any approved unbound adult must be individually enrolled by the operator
-- (private UID, never personal email in version control) before activation.
insert into private.demo_auth_origins(auth_user_id,origin,registered_at)
 select u.id,case when u.is_anonymous is true or child_access.auth_user_id is not null then 'anonymous' else 'guardian' end,
 coalesce(u.created_at,clock_timestamp())
 from auth.users u left join private.profile_access child_access
  on child_access.auth_user_id=u.id and child_access.access_kind='child_device'
 where u.deleted_at is null and (
 u.is_anonymous is true or child_access.auth_user_id is not null or (
  u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null
  and exists(select 1 from private.profile_access a join public.profiles p on p.id=a.profile_id
   join public.family_memberships m on m.guardian_profile_id=p.id and m.revoked_at is null
   join public.families f on f.id=m.family_id and f.archived_at is null
   where a.auth_user_id=u.id and a.revoked_at is null and a.access_kind='guardian_account'
    and p.kind='guardian' and p.archived_at is null)));
create index demo_auth_origins_anonymous_window on private.demo_auth_origins(registered_at)
 where origin='anonymous';
alter table private.demo_auth_policy enable row level security;
alter table private.demo_auth_origins enable row level security;
revoke all on private.demo_auth_policy,private.demo_auth_origins from public,anon,authenticated;

-- Auth only: fixed search_path and narrow execution grant avoid giving Auth
-- direct private row permissions. Never inspect or persist user_metadata.
create function private.demo_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare invited_id uuid; new_origin text; policy private.demo_auth_policy%rowtype;
 at_time timestamptz; accepted_count bigint;
 denied constant jsonb := '{"error":{"http_code":403,"message":"Registration restricted"}}'::jsonb;
begin
 if jsonb_typeof(event) is distinct from 'object'
    or jsonb_typeof(event->'user') is distinct from 'object'
    or jsonb_typeof(event#>'{user,id}') is distinct from 'string'
    or coalesce(event#>>'{user,id}','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or jsonb_typeof(event#>'{user,is_anonymous}') is distinct from 'boolean' then
  return denied;
 end if;
 invited_id:=(event#>>'{user,id}')::uuid;
 if event#>'{user,is_anonymous}'='true'::jsonb then
  if coalesce(event#>>'{user,email}','')<>'' or coalesce(event#>>'{user,phone}','')<>'' then return denied; end if;
  new_origin:='anonymous';
 else
  new_origin:='guardian';
 end if;
 -- Serialize global admissions without consuming or reserving a pairing code.
 perform pg_advisory_xact_lock(hashtextextended('crescedia-demo-auth-registration',0));
 select * into policy from private.demo_auth_policy where singleton;
 if not found then return denied; end if;
 if exists(select 1 from private.demo_auth_origins o where o.auth_user_id=invited_id) then return denied; end if;
 at_time:=clock_timestamp();
 if policy.restricted then
  if new_origin<>'anonymous' then return denied; end if;
  if not exists(
   select 1 from private.child_pairing_codes c
   join public.profiles child on child.id=c.child_profile_id and child.kind='child' and child.archived_at is null
   join public.families f on f.id=child.child_family_id and f.archived_at is null
   join public.family_memberships m on m.family_id=f.id and m.guardian_profile_id=c.created_by and m.revoked_at is null
   join public.profiles issuer on issuer.id=c.created_by and issuer.kind='guardian' and issuer.archived_at is null
   join private.profile_access ga on ga.profile_id=issuer.id and ga.access_kind='guardian_account' and ga.revoked_at is null
   join auth.users gu on gu.id=ga.auth_user_id and gu.email_confirmed_at is not null
    and not gu.is_anonymous and gu.deleted_at is null
   where c.consumed_at is null and c.revoked_at is null and c.expires_at>at_time
  ) then return denied; end if;
  select count(*) into accepted_count from private.demo_auth_origins o
   where o.origin='anonymous' and o.registered_at>at_time-policy.anonymous_window;
  if accepted_count>=policy.anonymous_limit then
   return '{"error":{"http_code":429,"message":"Registration temporarily limited"}}'::jsonb;
  end if;
 end if;
 insert into private.demo_auth_origins(auth_user_id,origin,registered_at)
 values(invited_id,new_origin,at_time);
 return '{}'::jsonb;
end $$;
revoke execute on function private.demo_before_user_created(jsonb) from public,anon,authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.demo_before_user_created(jsonb) to supabase_auth_admin;

-- Live DB role, not JWT/client metadata. Restricted mode also requires an
-- approved origin if Auth is misconfigured. Conversion never elevates a guest.
create or replace function private.identity_kind() returns text
language sql stable security definer set search_path='' as $$
 select case
   -- Auth can convert anonymous accounts to permanent identities. Preserve
   -- immutable child origin; active_profile still requires a live child link.
   when o.origin='anonymous' or (u.is_anonymous is true and o.origin is null
     and not coalesce((select restricted from private.demo_auth_policy where singleton),true))
       then 'child'
   when u.is_anonymous is false and u.email is not null and u.email_confirmed_at is not null
     and o.origin is distinct from 'anonymous'
     and (not coalesce((select restricted from private.demo_auth_policy where singleton),true) or o.origin='guardian')
       then 'guardian'
   else null end
 from auth.users u left join private.demo_auth_origins o on o.auth_user_id=u.id
 where u.id=auth.uid() and u.deleted_at is null
$$;
revoke execute on function private.identity_kind() from public,anon,authenticated;
