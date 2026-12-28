-- Local-only pgTAP: structural grants and targeted expired-code/service-limit failures.
begin;
set local search_path=public,extensions;
select plan(19);
select ok((select count(*)=9 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where c.relrowsecurity and (n.nspname,c.relname) in (('public','families'),('public','profiles'),('public','family_memberships'),
  ('private','profile_access'),('private','child_pairing_codes'),('private','pairing_secret'),('private','pairing_policy'),
  ('private','pairing_attempts'),('private','pairing_service_attempts'))), 'all nine tables enforce RLS');
select ok(not has_table_privilege('anon','public.families','SELECT'), 'unauthenticated cannot list family');
select ok(has_table_privilege('authenticated','public.profiles','SELECT'), 'authenticated read is RLS-filtered');
select ok(not has_table_privilege('authenticated','public.profiles','INSERT'), 'client cannot insert arbitrary profiles');
select ok(not has_table_privilege('authenticated','public.family_memberships','UPDATE'), 'client cannot elevate membership');
select ok(not has_table_privilege('authenticated','private.profile_access','SELECT'), 'identity mapping private');
select ok(not has_table_privilege('authenticated','private.child_pairing_codes','SELECT'), 'verifier private');
select ok(not has_table_privilege('authenticated','private.pairing_secret','SELECT'), 'HMAC key private');
select ok(not has_schema_privilege('authenticated','private','USAGE'), 'private schema not callable');
select ok(not has_function_privilege('anon','public.pair_child_device(text,text)','EXECUTE'), 'pairing requires authenticated identity');
select ok(has_function_privilege('authenticated','public.pair_child_device(text,text)','EXECUTE'), 'authenticated can call bounded bootstrap');
select is((select octet_length(secret) from private.pairing_secret),32,'server-generated 256-bit HMAC key');

insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
values
 ('10000000-0000-4000-8000-000000000001','pgtap-guardian@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('10000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now());
do $$ begin perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true); end $$;
select is(public.create_family('Fixture expiry','Fixture adult','UTC')->>'ok','true','confirmed guardian creates family');
select is(public.create_child((select id from public.families where name='Fixture expiry'),'Fixture expired child')->>'ok','true','guardian creates child');
insert into private.child_pairing_codes(child_profile_id,created_by,code_verifier,created_at,expires_at)
select child.id,guardian.id,private.code_verifier('12345678'),clock_timestamp()-interval '20 minutes',clock_timestamp()-interval '10 minutes'
from public.profiles child,public.profiles guardian where child.display_name='Fixture expired child' and guardian.display_name='Fixture adult';
do $$ begin perform set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true); end $$;
select is(public.pair_child_device('12345678','Fixture device')->>'error','invalid_code','expired code rejected uniformly');
select ok(not exists(select 1 from private.profile_access where auth_user_id='10000000-0000-4000-8000-000000000002'),'no orphan session on expired code');
select is((select attempts from private.pairing_attempts where auth_user_id='10000000-0000-4000-8000-000000000002'),1,'failed attempt recorded');
update private.pairing_policy set identity_limit=5,service_limit=5;
update private.pairing_service_attempts set attempts=5 where operation='consume';
select is(public.pair_child_device('12345678','Fixture device')->>'error','rate_limited','service aggregate limit enforced');
select ok(not exists(select 1 from private.profile_access where auth_user_id='10000000-0000-4000-8000-000000000002'),'rate limit leaves no binding');
select * from finish();
rollback;
