-- Local transaction only: hook admission and immutable anonymous origin.
begin;
set local search_path=public,extensions;
select plan(29);
select ok(has_function_privilege('supabase_auth_admin','private.demo_before_user_created(jsonb)','EXECUTE')
 and not has_function_privilege('anon','private.demo_before_user_created(jsonb)','EXECUTE')
 and not has_function_privilege('authenticated','private.demo_before_user_created(jsonb)','EXECUTE'),'hook executes only through Auth service');
select ok(not has_table_privilege('authenticated','private.demo_auth_origins','INSERT')
 and not has_table_privilege('authenticated','private.demo_auth_policy','UPDATE'),'clients cannot alter registration origins or policy');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
 values('29000000-0000-4000-8000-000000000001','demo-guardian@example.com',now(),false,'authenticated','authenticated',now(),now());
insert into private.demo_auth_origins(auth_user_id,origin) values('29000000-0000-4000-8000-000000000001','guardian');
update private.demo_auth_policy set restricted=true,anonymous_limit=2 where singleton;
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010"}}'::jsonb)->'error'->>'http_code','403','missing server boolean denied');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":"true"}}'::jsonb)->'error'->>'http_code','403','string boolean denied');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":false,"user_metadata":{"is_anonymous":true}}}'::jsonb)->'error'->>'http_code','403','metadata spoof does not bypass adult restriction');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','anonymous registration denied without outstanding code');
set local role authenticated;
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000001',true);
select is(public.create_family('Demo hook fixture','Approved guardian','UTC')->>'ok','true','approved existing guardian still bootstraps family');
select set_config('demo.family',(public.access_context()->'data'->'families'->0->>'id'),true);
select set_config('demo.child',(public.create_child(current_setting('demo.family')::uuid,'Demo hook child')->'data'->>'id'),true);
select set_config('demo.codeid',(public.generate_pairing_code(current_setting('demo.child')::uuid)->'data'->>'id'),true);
reset role;
-- A still-unexpired code is insufficient if its issuer is no longer live.
update private.profile_access set revoked_at=now()
 where auth_user_id='29000000-0000-4000-8000-000000000001' and access_kind='guardian_account';
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','revoked issuer profile access cannot open registration');
update private.profile_access set revoked_at=null
 where auth_user_id='29000000-0000-4000-8000-000000000001' and access_kind='guardian_account';
update auth.users set deleted_at=now() where id='29000000-0000-4000-8000-000000000001';
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','deleted issuer Auth identity cannot open registration');
update auth.users set deleted_at=null,email_confirmed_at=null where id='29000000-0000-4000-8000-000000000001';
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','unconfirmed issuer Auth identity cannot open registration');
update auth.users set email_confirmed_at=now(),is_anonymous=true where id='29000000-0000-4000-8000-000000000001';
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','anonymous issuer Auth identity cannot open registration');
update auth.users set is_anonymous=false where id='29000000-0000-4000-8000-000000000001';
select ok(not exists(select 1 from private.demo_auth_origins where auth_user_id='29000000-0000-4000-8000-000000000010')
 and (select consumed_at is null and revoked_at is null from private.child_pairing_codes where id=current_setting('demo.codeid')::uuid),
 'denied registrations do not spend global cap or touch outstanding code');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000010","is_anonymous":true}}'::jsonb),'{}'::jsonb,'valid outstanding code permits anonymous Auth admission');
select ok((select origin='anonymous' from private.demo_auth_origins where auth_user_id='29000000-0000-4000-8000-000000000010')
 and not exists(select 1 from auth.users where id='29000000-0000-4000-8000-000000000010'),'origin recorded before Auth row insertion');
select ok((select consumed_at is null and revoked_at is null from private.child_pairing_codes where id=current_setting('demo.codeid')::uuid),'hook does not consume or reserve code');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000011","is_anonymous":true}}'::jsonb),'{}'::jsonb,'second anonymous admission permitted within limit');
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000012","is_anonymous":true}}'::jsonb)->'error'->>'http_code','429','global admission cap enforced');
update private.child_pairing_codes set created_at=clock_timestamp()-interval '20 minutes',expires_at=clock_timestamp()-interval '1 minute'
 where id=current_setting('demo.codeid')::uuid;
select is(private.demo_before_user_created('{"user":{"id":"29000000-0000-4000-8000-000000000012","is_anonymous":true}}'::jsonb)->'error'->>'http_code','403','expired code cannot open registration even at cap');
-- Simulate Auth's supported anonymous-to-permanent conversion after recording
-- the origin. This is a DB authorization test, not a provider mutation.
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
 values('29000000-0000-4000-8000-000000000010',null,null,true,'authenticated','authenticated',now(),now()),
 ('29000000-0000-4000-8000-000000000020','unknown-guardian@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('29000000-0000-4000-8000-000000000011',null,null,true,'authenticated','authenticated',now(),now());
insert into private.profile_access(auth_user_id,profile_id,access_kind)
 values('29000000-0000-4000-8000-000000000011',current_setting('demo.child')::uuid,'child_device');
set local role authenticated;
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000011',true);
select is(public.access_context()->'data'->>'kind','child','paired anonymous identity before conversion');
select is((select count(*)::int from public.profiles),1,'paired anonymous sees own profile before conversion');
reset role;
update auth.users set is_anonymous=false,email='converted-guest@example.com',email_confirmed_at=now()
 where id='29000000-0000-4000-8000-000000000010';
set local role authenticated;
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000010',true);
select is(public.create_family('Unauthorized','Converted guest','UTC')->>'error','unauthorized','converted anonymous origin never promotes to guardian');
select is(public.access_context()->'data'->>'kind','unpaired-child','converted unbound origin stays child without profile');
select is((select count(*)::int from public.profiles),0,'converted unbound child sees no profile');
reset role;
update auth.users set is_anonymous=false,email='converted-paired@example.com',email_confirmed_at=now() where id='29000000-0000-4000-8000-000000000011';
set local role authenticated;
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000011',true);
select is(public.access_context()->'data'->>'kind','child','paired origin preserves child kind after conversion');
select is((select id from public.profiles),current_setting('demo.child')::uuid,'converted paired child retains only own profile');
select is(public.create_family('Unauthorized','Converted paired','UTC')->>'error','unauthorized','converted paired child never becomes guardian');
reset role;
update private.profile_access set revoked_at=now() where auth_user_id='29000000-0000-4000-8000-000000000011';
set local role authenticated;
select is(public.access_context()->'data','{"kind":"revoked"}'::jsonb,'converted child loses access immediately after revocation');
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000020',true);
select is(public.create_family('Unauthorized','Unknown adult','UTC')->>'error','unauthorized','unapproved adult remains denied even if Auth hook absent');
select set_config('request.jwt.claim.sub','29000000-0000-4000-8000-000000000001',true);
select is(public.access_context()->'data'->>'kind','guardian','established guardian access unchanged');
reset role;
select * from finish();
rollback;
