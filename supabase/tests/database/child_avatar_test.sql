-- Synthetic local-only avatar regression.
begin;
set local search_path=public,extensions;
select plan(15);
select ok(has_function_privilege('authenticated','public.create_child(uuid,text,text)','EXECUTE'),'authenticated can call new overload');
select ok(not has_function_privilege('anon','public.create_child(uuid,text,text)','EXECUTE') and not has_function_privilege('service_role','public.create_child(uuid,text,text)','EXECUTE'),'new overload is not executable by anon/service role');
select ok(has_function_privilege('authenticated','public.create_child(uuid,text)','EXECUTE') and not has_function_privilege('anon','public.create_child(uuid,text)','EXECUTE'),'old overload retains ACL');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('26000000-0000-4000-8000-000000000001','avatar-owner@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('26000000-0000-4000-8000-000000000002','avatar-other@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('26000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now());
do $$
declare fam uuid; other_fam uuid;
begin
 perform set_config('request.jwt.claim.sub','26000000-0000-4000-8000-000000000001',true);
 perform public.create_family('Avatar family','Avatar owner','America/Sao_Paulo');
 select id into fam from public.families where name='Avatar family';
 perform set_config('avatar.family',fam::text,true);
 perform set_config('request.jwt.claim.sub','26000000-0000-4000-8000-000000000002',true);
 perform public.create_family('Avatar other family','Avatar other','America/Sao_Paulo');
 select id into other_fam from public.families where name='Avatar other family';
 perform set_config('avatar.other',other_fam::text,true);
 perform set_config('request.jwt.claim.sub','26000000-0000-4000-8000-000000000001',true);
end $$;
set local role authenticated;
select is(public.create_child(current_setting('avatar.family')::uuid,'Avatar legacy')->'data'->'avatarKey','null'::jsonb,'legacy callers retain null avatar');
select is(public.create_child(current_setting('avatar.family')::uuid,'Avatar explicit null',null)->'data'->'avatarKey','null'::jsonb,'explicit null accepted');
select is(public.create_child(current_setting('avatar.family')::uuid,'Avatar chosen','crown')->'data'->>'avatarKey','crown','selected icon returned in create DTO');
select is((select avatar_key from public.profiles where display_name='Avatar chosen'),'crown','chosen avatar stored');
select is((select child->>'avatarKey' from jsonb_array_elements(public.access_context()->'data'->'families') f cross join lateral jsonb_array_elements(f->'children') child where child->>'displayName'='Avatar chosen'),'crown','guardian context includes chosen avatar');
select is((select count(*)::int from unnest(array['star','heart','book','sports','sleep','cat','butterfly','crown']) key where public.create_child(current_setting('avatar.family')::uuid,'Avatar '||key,key)->'data'->>'avatarKey'=key),8,'all eight exact catalog keys accepted');
select is((select count(*)::int from unnest(array['STAR',' star ','','https://example.com/avatar','random']) key where public.create_child(current_setting('avatar.family')::uuid,'Avatar invalid',key)->>'error'='validation_error'),5,'invalid avatar keys rejected');
select is((select count(*)::int from public.profiles where display_name='Avatar invalid'),0,'invalid input creates no profile');
select is(public.create_child(current_setting('avatar.other')::uuid,'Avatar forbidden','heart')->>'error','forbidden','guardian cannot create in unrelated family');
select is(public.create_child(current_setting('avatar.family')::uuid,' ','heart')->>'error','validation_error','display name validation retained');
reset role;
insert into private.profile_access(auth_user_id,profile_id,access_kind)
 select '26000000-0000-4000-8000-000000000003',id,'child_device' from public.profiles where display_name='Avatar chosen';
select set_config('request.jwt.claim.sub','26000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select is(public.create_child(current_setting('avatar.family')::uuid,'Avatar child forbidden','book')->>'error','forbidden','paired child cannot create profile');
select is(public.access_context()->'data'->'profile'->>'avatarKey','crown','paired child context includes icon');
reset role;
select * from finish();
rollback;
