-- B08: real database RPCs under synthetic authenticated JWT claims.
begin;
set local search_path=public,extensions;
select plan(24);
select ok(not has_function_privilege('anon','public.get_my_task(uuid)','EXECUTE') and not has_function_privilege('anon','public.start_my_task(uuid)','EXECUTE') and not has_function_privilege('anon','public.complete_my_task_step(uuid,uuid)','EXECUTE'),'anon denied');
select ok(not has_function_privilege('authenticated','private.guided_task_snapshot(uuid)','EXECUTE') and not has_function_privilege('authenticated','private.lock_guided_task(uuid)','EXECUTE'),'private bypass denied');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('23000000-0000-4000-8000-000000000001','b08-owner-a@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('23000000-0000-4000-8000-000000000002','b08-owner-b@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('23000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now()),
 ('23000000-0000-4000-8000-000000000004',null,null,true,'authenticated','authenticated',now(),now()),
 ('23000000-0000-4000-8000-000000000005',null,null,true,'authenticated','authenticated',now(),now());
create function pg_temp.b08_task(p_child uuid,p_title text,p_tz text,p_time text default null) returns jsonb language sql as $$
 select jsonb_build_object('title',p_title,'description',null,'category','routine','iconKey','star',
   'durationMinutes',5,'points',2,'confirmationMode','self','recurrence','daily',
   'startsOn',(statement_timestamp() at time zone p_tz)::date-5,'endsOn',null,'weekdays',null,
   'scheduledTime',p_time,'dayPeriod',case when p_time is null then 'morning' else null end,
   'childIds',jsonb_build_array(p_child),'steps',jsonb_build_array(jsonb_build_object('instruction','Primeiro','durationMinutes',2),jsonb_build_object('instruction','Segundo','durationMinutes',null)))
$$;
do $$ declare fa uuid; fb uuid; ca uuid; cb uuid; cc uuid; ta uuid; tc uuid; local_a date; historical date;
begin
 perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B08 family A','B08 adult A','America/Sao_Paulo');
 select id into fa from public.families where name='B08 family A';
 perform public.create_child(fa,'B08 child A'); perform public.create_child(fa,'B08 child B');
 select id into ca from public.profiles where display_name='B08 child A';
 select id into cb from public.profiles where display_name='B08 child B';
 perform public.save_task_definition(fa,null,pg_temp.b08_task(ca,'Original A','America/Sao_Paulo','07:30'));
 select id into ta from public.tasks where family_id=fa and title='Original A';
 perform public.save_task_definition(fa,null,pg_temp.b08_task(ca,'Cancelled A','America/Sao_Paulo'));
 perform public.save_task_definition(fa,null,pg_temp.b08_task(cb,'Sibling B','America/Sao_Paulo'));
 local_a:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date; historical:=local_a-1;
 -- A pre-existing historical snapshot must survive definition edits.
 update public.task_occurrences set scheduled_date=historical,title='Historical A',status='completed',confirmed_at=clock_timestamp()
   where id=(select id from public.task_occurrences where task_id=ta order by scheduled_date desc limit 1);
 perform public.save_task_definition(fa,ta,pg_temp.b08_task(ca,'Updated A','America/Sao_Paulo','07:30'));
 update public.task_occurrences set status='cancelled' where task_id=(select id from public.tasks where family_id=fa and title='Cancelled A') and scheduled_date=local_a;
 perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000002',true);
 perform public.create_family('B08 family B','B08 adult B','Pacific/Kiritimati');
 select id into fb from public.families where name='B08 family B';
 perform public.create_child(fb,'B08 child C'); select id into cc from public.profiles where display_name='B08 child C';
 perform public.save_task_definition(fb,null,pg_temp.b08_task(cc,'Foreign C','Pacific/Kiritimati'));
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values
 ('23000000-0000-4000-8000-000000000003',ca,'child_device'),
 ('23000000-0000-4000-8000-000000000004',cb,'child_device');
 perform set_config('b08.fa',fa::text,true); perform set_config('b08.fb',fb::text,true);
 perform set_config('b08.ca',ca::text,true); perform set_config('b08.cb',cb::text,true); perform set_config('b08.cc',cc::text,true);
 perform set_config('b08.today',local_a::text,true);
 perform set_config('b08.occ',(select id from public.task_occurrences where task_id=ta and scheduled_date=local_a)::text,true);
 perform set_config('b08.first',(select id from public.task_occurrence_steps where occurrence_id=current_setting('b08.occ')::uuid and position=1)::text,true);
 perform set_config('b08.second',(select id from public.task_occurrence_steps where occurrence_id=current_setting('b08.occ')::uuid and position=2)::text,true);
 perform set_config('b08.sibling',(select o.id from public.task_occurrences o join public.tasks t on t.id=o.task_id where t.title='Sibling B' and o.scheduled_date=local_a)::text,true);
 perform set_config('b08.foreign',(select o.id from public.task_occurrences o join public.tasks t on t.id=o.task_id where t.title='Foreign C' order by o.scheduled_date limit 1)::text,true);
 perform set_config('b08.cancelled',(select o.id from public.task_occurrences o join public.tasks t on t.id=o.task_id where t.title='Cancelled A' and o.scheduled_date=local_a)::text,true);
 perform set_config('b08.completed',(select id from public.task_occurrences where task_id=ta and status='completed')::text,true);
 perform set_config('b08.monday',((select week_start from private.task_calendar_bounds(statement_timestamp(),'America/Sao_Paulo')))::text,true);
 perform set_config('b08.past_week',(historical-(extract(isodow from historical)::int-1))::text,true);
 perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000001',true);
end $$;

set local role authenticated;
select is(public.get_my_task(current_setting('b08.occ')::uuid)->>'error','forbidden','guardian cannot impersonate child execution');
do $$ begin perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000003',true); end $$;
select is(public.get_my_task(current_setting('b08.sibling')::uuid)->>'error','forbidden','sibling snapshot denied');
select is(public.start_my_task(current_setting('b08.foreign')::uuid)->>'error','forbidden','foreign occurrence denied');
select is(public.start_my_task(current_setting('b08.cancelled')::uuid)->>'error','invalid_state','cancelled cannot start');
select is(public.start_my_task(current_setting('b08.completed')::uuid)->>'error','invalid_state','completed cannot start');
select ok((select r->'data'->>'title'='Updated A' and r->'data'->>'durationMinutes'='5' and r->'data'->>'status'='pending'
 and r->'data'->'steps'->0->>'instruction'='Primeiro' and r->'data'->'steps'->1->'durationMinutes'='null'::jsonb
 and (r->'data') ?& array['id','title','description','category','iconKey','status','durationMinutes','steps','attemptId','attemptNumber'] and not exists(select 1 from jsonb_object_keys(r->'data') as actual(key) where actual.key<>all(array['id','title','description','category','iconKey','status','durationMinutes','steps','attemptId','attemptNumber'])) and (r->'data'->>'attemptId')::uuid is not null and r->'data'->>'attemptNumber'='1' from public.get_my_task(current_setting('b08.occ')::uuid) r),'ordered strict snapshot and nullable step duration');
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.first')::uuid)->>'error','invalid_state','step needs start');
select is(public.start_my_task(current_setting('b08.occ')::uuid)->'data'->>'status','in_progress','start persists execution');
reset role;
create temporary table b08_started as select started_at,started_by,updated_at,points from public.task_occurrences where id=current_setting('b08.occ')::uuid;
select ok((select started_at is not null and started_by=current_setting('b08.ca')::uuid from b08_started),'start captures actual child actor');
set local role authenticated;
select is(public.start_my_task(current_setting('b08.occ')::uuid)->'data'->>'status','in_progress','start retry succeeds');
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.second')::uuid)->>'error','invalid_state','cannot skip first step');
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,'00000000-0000-4000-8000-000000000000'::uuid)->>'error','forbidden','unknown step denied');
reset role;
select ok((select (o.started_at,o.started_by,o.updated_at,o.points)=(s.started_at,s.started_by,s.updated_at,s.points) from public.task_occurrences o cross join b08_started s where o.id=current_setting('b08.occ')::uuid),'retries and denials preserve audit and points');
set local role authenticated;
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.first')::uuid)->'data'->'steps'->0->>'done','true','first step persists');
reset role;
create temporary table b08_done as select done_at,done_by from public.task_occurrence_steps where id=current_setting('b08.first')::uuid;
set local role authenticated;
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.first')::uuid)->'data'->'steps'->0->>'done','true','first step retry succeeds');
reset role;
select ok((select (s.done_at,s.done_by)=(d.done_at,d.done_by) and s.done_by=current_setting('b08.ca')::uuid from public.task_occurrence_steps s cross join b08_done d where s.id=current_setting('b08.first')::uuid),'step audit immutable with actual actor');
set local role authenticated;
select ok((select r->'data'->>'status'='in_progress' and r->'data'->'steps'->1->>'done'='true' from public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.second')::uuid) r),'last step remains execution not completion');
reset role;
select ok((select status='in_progress' and submitted_at is null and submitted_by is null and confirmed_at is null and confirmed_by is null and points=2 from public.task_occurrences where id=current_setting('b08.occ')::uuid),'no submission, confirmation or points change');
-- Edit definition under guardian identity; execution snapshot must not change.
do $$ begin perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000001',true);
 perform public.save_task_definition(current_setting('b08.fa')::uuid,(select task_id from public.task_occurrences where id=current_setting('b08.occ')::uuid),pg_temp.b08_task(current_setting('b08.ca')::uuid,'Later title','America/Sao_Paulo','08:00'));
 perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000003',true); end $$;
set local role authenticated;
select ok((select r->'data'->>'title'='Updated A' and r->'data'->'steps'->0->>'done'='true' and r->'data'->'steps'->1->>'done'='true' from public.get_my_task(current_setting('b08.occ')::uuid) r),'started snapshot frozen across edits');
reset role;
update private.profile_access set revoked_at=clock_timestamp() where auth_user_id='23000000-0000-4000-8000-000000000003';
set local role authenticated;
select is(public.get_my_task(current_setting('b08.occ')::uuid)->>'error','forbidden','revoked JWT read denied');
select is(public.complete_my_task_step(current_setting('b08.occ')::uuid,current_setting('b08.first')::uuid)->>'error','forbidden','revoked JWT mutation denied');
do $$ begin perform set_config('request.jwt.claim.sub','23000000-0000-4000-8000-000000000005',true); end $$;
select is(public.start_my_task(current_setting('b08.occ')::uuid)->>'error','forbidden','unpaired child denied');
reset role;
select * from finish();
rollback;
