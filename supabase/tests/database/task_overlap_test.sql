-- B09 guardian preference default enabled, actor-specific opt-out and coverage.
begin;
set local search_path=public,extensions;
select plan(30);
select is((select first_date::text||'/'||last_date::text from private.task_overlap_window('2027-02-01','2027-02-10',array[3]::smallint[])),'2027-02-03/2027-02-10','finite recurrence intersection first and last eligible');
select is((select count(*)::int from private.task_overlap_window('2027-02-01','2027-02-02',array[3]::smallint[])),0,'no overlap when common weekdays outside interval');
select ok(not has_table_privilege('authenticated','private.task_overlap_preferences','SELECT') and not has_table_privilege('authenticated','private.task_overlap_authorizations','UPDATE'),'private preferences and authorizations denied');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('25000000-0000-4000-8000-000000000001','b09-pref-a@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('25000000-0000-4000-8000-000000000002','b09-pref-b@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('25000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now());
do $$
declare fam uuid; child uuid; a uuid; b uuid; today date;
begin
 perform set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B09 pref family','B09 pref A','America/Sao_Paulo');
 select id into fam from public.families where name='B09 pref family'; a:=private.active_profile();
 perform public.create_child(fam,'B09 pref child');
 select id into child from public.profiles where display_name='B09 pref child';
 insert into public.profiles(kind,display_name) values('guardian','B09 pref B') returning id into b;
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values
 ('25000000-0000-4000-8000-000000000002',b,'guardian_account'),
 ('25000000-0000-4000-8000-000000000003',child,'child_device');
 insert into public.family_memberships(family_id,guardian_profile_id) values(fam,b);
 today:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 perform set_config('b09p.fam',fam::text,true); perform set_config('b09p.child',child::text,true);
 perform set_config('b09p.a',a::text,true); perform set_config('b09p.b',b::text,true);
 perform set_config('b09p.day',today::text,true);
end $$;
create function pg_temp.individual_input(p_delta integer) returns jsonb language sql as $$
 select jsonb_build_object('title','Reusable task','description',null,'category','routine','iconKey','book',
 'durationMinutes',5,'points',2,'confirmationMode','self','recurrence','daily','startsOn',current_setting('b09p.day')::date+p_delta,
 'endsOn',null,'weekdays',null,'scheduledTime',null,'dayPeriod','morning',
 'childIds',jsonb_build_array(current_setting('b09p.child')::uuid),'steps','[]'::jsonb)
$$;
create function pg_temp.group_input(p_delta integer) returns jsonb language sql as $$
 select jsonb_build_object('title','Autonomia','mode','choose_one','recurrence','daily',
 'startsOn',current_setting('b09p.day')::date+p_delta,'endsOn',null,'weekdays',null,'scheduledTime',null,'dayPeriod','evening',
 'childIds',jsonb_build_array(current_setting('b09p.child')::uuid),
 'itemTaskIds',jsonb_build_array(current_setting('b09p.task')::uuid,current_setting('b09p.temp1')::uuid,current_setting('b09p.temp2')::uuid))
$$;
create function pg_temp.template_input(p_title text) returns jsonb language sql as $$
 select jsonb_build_object('title',p_title,'description',null,'category','routine','iconKey','star',
 'durationMinutes',4,'points',1,'confirmationMode','self','steps',jsonb_build_array(jsonb_build_object('instruction','Preparar','durationMinutes',2)))
$$;
set local role authenticated;
select is(public.get_my_task_overlap_preference()->'data'->>'allowOverlap','true','guardian default duplication enabled');
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,null,pg_temp.individual_input(40))->>'ok','true','standalone future task created');
do $$
declare reply jsonb;
begin
 perform set_config('b09p.task',(select id::text from public.tasks where family_id=current_setting('b09p.fam')::uuid and title='Reusable task'),true);
 reply:=public.save_group_task_template(current_setting('b09p.fam')::uuid,null,pg_temp.template_input('Template A'));
 perform set_config('b09p.temp1',reply->'data'->>'id',true);
 reply:=public.save_group_task_template(current_setting('b09p.fam')::uuid,null,pg_temp.template_input('Template B'));
 perform set_config('b09p.temp2',reply->'data'->>'id',true);
end $$;
select is(jsonb_array_length(public.list_task_definitions(current_setting('b09p.fam')::uuid)->'data'),1,'group-only content omitted from standalone definitions');
select is(jsonb_array_length(public.list_group_task_templates(current_setting('b09p.fam')::uuid)->'data'),3,'group editor can reuse both standalone and group-only definitions');
do $$ declare reply jsonb; begin
 reply:=public.save_task_group(current_setting('b09p.fam')::uuid,null,pg_temp.group_input(39));
 perform set_config('b09p.group',reply->'data'->>'id',true);
end $$;
select is(jsonb_array_length(public.list_task_groups(current_setting('b09p.fam')::uuid)->'data'),1,'default-enabled overlap allowed beyond horizon');
reset role;
select ok((select first_date=current_setting('b09p.day')::date+40 and last_date is null and approved_by=current_setting('b09p.a')::uuid
 from private.task_overlap_authorizations where group_id=current_setting('b09p.group')::uuid and retired_at is null),'future overlap recorded with real author');
select is((select count(*)::int from public.task_occurrences where child_profile_id=current_setting('b09p.child')::uuid),0,'no distant future obligations fabricated');
set local role authenticated;
select is(public.set_my_task_overlap_preference(false)->'data'->>'allowOverlap','false','guardian opted out');
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,current_setting('b09p.task')::uuid,pg_temp.individual_input(39))->>'error','conflict','opt-out rejects additional overlap from B06 edit');
reset role;
select is((select starts_on::text from public.tasks where id=current_setting('b09p.task')::uuid),(current_setting('b09p.day')::date+40)::text,'failed expansion rolled back schedule');
do $$ begin perform set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000002',true); end $$;
set local role authenticated;
select is(public.get_my_task_overlap_preference()->'data'->>'allowOverlap','true','other guardian preference not changed');
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,current_setting('b09p.task')::uuid,pg_temp.individual_input(39))->>'ok','true','enabled peer may expand overlap');
reset role;
select ok((select approved_by=current_setting('b09p.b')::uuid and first_date=current_setting('b09p.day')::date+39 from private.task_overlap_authorizations
 where group_id=current_setting('b09p.group')::uuid and retired_at is null),'expansion records peer actor');
do $$ begin perform set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000001',true); end $$;
set local role authenticated;
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,current_setting('b09p.task')::uuid,
 pg_temp.individual_input(39)||'{"description":"Updated content"}'::jsonb)->>'ok','true','opt-out preserves existing overlap when only content changes');
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,current_setting('b09p.task')::uuid,pg_temp.individual_input(41))->>'ok','true','opt-out may shrink overlap');
select is(public.save_task_group(current_setting('b09p.fam')::uuid,null,pg_temp.group_input(39))->>'error','conflict','opt-out rejects new group overlap');
select is(public.save_task_definition(current_setting('b09p.fam')::uuid,current_setting('b09p.task')::uuid,pg_temp.individual_input(40))->>'error','conflict','shrunk days cannot silently reappear');
select is(public.save_task_group(current_setting('b09p.fam')::uuid,current_setting('b09p.group')::uuid,pg_temp.group_input(42))->>'ok','true','opt-out may shrink group overlap');
select is(public.save_task_group(current_setting('b09p.fam')::uuid,current_setting('b09p.group')::uuid,pg_temp.group_input(41))->>'error','conflict','group edit cannot expand grandfathered overlap');
reset role;
select is((select count(*)::int from public.task_groups where family_id=current_setting('b09p.fam')::uuid),1,'denied group creation rolled back');
set local role authenticated;
select is(public.get_my_task_overlap_preference()->'data'->>'allowOverlap','false','peer did not modify opt-out');
select is(public.archive_task_group(current_setting('b09p.fam')::uuid,current_setting('b09p.group')::uuid)->>'ok','true','archive removes only future group schedule');
reset role;
select is((select count(*)::int from private.task_overlap_authorizations where family_id=current_setting('b09p.fam')::uuid and retired_at is null),0,'conflict no longer active; authorization history retained');
set local role authenticated;
select is(public.save_task_group(current_setting('b09p.fam')::uuid,null,pg_temp.group_input(0)||jsonb_build_object(
 'title','Group-only routine','mode','reorder','recurrence','once','itemTaskIds',jsonb_build_array(current_setting('b09p.temp1')::uuid,current_setting('b09p.temp2')::uuid)))->>'ok','true','opt-out can create group-only routine');
reset role;
select is((select count(*)::int from public.task_occurrences where child_profile_id=current_setting('b09p.child')::uuid and scheduled_date=current_setting('b09p.day')::date
 and group_occurrence_id is not null and status='pending'),2,'real guardian group save materializes two pending tasks');
do $$ begin perform set_config('request.jwt.claim.sub','25000000-0000-4000-8000-000000000003',true); end $$;
set local role authenticated;
select is(public.get_my_task_overlap_preference()->>'error','forbidden','child cannot read guardian preference');
select is(public.set_my_task_overlap_preference(true)->>'error','forbidden','child cannot change guardian preference');
reset role;
select * from finish();
rollback;
