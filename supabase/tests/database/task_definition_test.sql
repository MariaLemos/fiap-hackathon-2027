-- B06 local structural/behavior pgTAP. No production identities or scheduler.
begin;
set local search_path=public,extensions;
select plan(40);
select ok((select count(*)=5 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relrowsecurity and c.relname in ('tasks','task_assignments','task_steps','task_occurrences','task_occurrence_steps')),'five task tables enforce RLS');
select ok(not has_table_privilege('anon','public.tasks','SELECT'),'anonymous role no task reads');
select ok(not has_table_privilege('authenticated','public.tasks','INSERT'),'no client definition write');
select ok(not has_table_privilege('authenticated','public.task_occurrences','UPDATE'),'no client snapshot mutation');
select ok(not has_function_privilege('anon','public.save_task_definition(uuid,uuid,jsonb)','EXECUTE'),'task write requires authenticated identity');
select ok(not has_function_privilege('authenticated','private.reconcile_task(uuid,integer,date)','EXECUTE'),'internal materializer not client-callable');
update private.task_generation_policy set horizon_days=7;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('20000000-0000-4000-8000-000000000001','pgtap-tasks-a@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('20000000-0000-4000-8000-000000000002','pgtap-tasks-b@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('20000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now());
do $$ begin perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B06 family A','B06 guardian A','America/Sao_Paulo');
 perform public.create_child((select id from public.families where name='B06 family A'),'B06 child A');
 perform public.create_child((select id from public.families where name='B06 family A'),'B06 child B');
 perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
 perform public.create_family('B06 family B','B06 guardian B','UTC');
 perform public.create_child((select id from public.families where name='B06 family B'),'B06 child C');
 perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
end $$;
create function pg_temp.task_input() returns jsonb language sql as $$
 select jsonb_build_object('title','Preparar mochila','description','Materiais','category','school','iconKey','book',
 'durationMinutes',10,'points',4,'confirmationMode','guardian','recurrence','weekly','startsOn',(clock_timestamp() at time zone 'America/Sao_Paulo')::date,
 'endsOn',null,'weekdays',jsonb_build_array(extract(isodow from (clock_timestamp() at time zone 'America/Sao_Paulo')::date)::int,
 extract(isodow from ((clock_timestamp() at time zone 'America/Sao_Paulo')::date+2))::int),
 'scheduledTime',null,'dayPeriod','morning','childIds',(select jsonb_agg(id) from public.profiles where display_name in ('B06 child A','B06 child B')),
 'steps',jsonb_build_array(jsonb_build_object('instruction','Separar cadernos','durationMinutes',5)))
$$;
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,
 pg_temp.task_input()||jsonb_build_object('iconKey','invalid'))->>'error','validation_error','invalid visual catalog rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,
 pg_temp.task_input()||jsonb_build_object('childIds',(select jsonb_agg(id) from public.profiles where display_name='B06 child C')))->>'error','forbidden','cross-family assignment denied');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('scheduledTime','24:00','dayPeriod',null))->>'error','validation_error','server rejects noncanonical 24:00');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('scheduledTime','07:30:15','dayPeriod',null))->>'error','validation_error','server rejects seconds');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('startsOn','12/28/2026'))->>'error','validation_error','server rejects non-ISO local date');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('title',E'\t\n'))->>'error','validation_error','server rejects whitespace-only title');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('title',U&'\00A0\FEFF'))->>'error','validation_error','server rejects Unicode whitespace-only title');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||jsonb_build_object('steps',jsonb_build_array(jsonb_build_object('instruction',E'\n\t','durationMinutes',null))))->>'error','validation_error','server rejects whitespace-only step');
-- P2 contract: use authenticated role, bypass client validation deliberately.
set local role authenticated;
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"description":{"foo":1}}'::jsonb)->>'error','validation_error','object description rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"description":12}'::jsonb)->>'error','validation_error','number description rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"description":true}'::jsonb)->>'error','validation_error','boolean description rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"weekdays":["1"]}'::jsonb)->>'error','validation_error','numeric string weekday rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"weekdays":[1.5]}'::jsonb)->>'error','validation_error','fractional weekday rejected before cast');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"weekdays":[1,null]}'::jsonb)->>'error','validation_error','null weekday rejected');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input()||'{"weekdays":[8]}'::jsonb)->>'error','validation_error','out-of-range weekday rejected');
reset role;
select ok(not exists(select 1 from public.tasks) and not exists(select 1 from public.task_assignments) and not exists(select 1 from public.task_steps)
 and not exists(select 1 from public.task_occurrences) and not exists(select 1 from public.task_occurrence_steps),'invalid definitions created no rows');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),null,pg_temp.task_input())->>'ok','true','guardian saves validated recurring task');
-- Fingerprint every task table before direct malformed edit attempts.
create temporary table b06_json_before as
select md5(concat(
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.tasks t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_assignments t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_steps t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_occurrences t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_occurrence_steps t))) as digest;
set local role authenticated;
select is(public.save_task_definition((select id from public.families where name='B06 family A'),(select id from public.tasks where title='Preparar mochila'),pg_temp.task_input()||'{"description":[]}'::jsonb)->>'error','validation_error','array description rejected on edit');
select is(public.save_task_definition((select id from public.families where name='B06 family A'),(select id from public.tasks where title='Preparar mochila'),pg_temp.task_input()||'{"weekdays":[true]}'::jsonb)->>'error','validation_error','boolean weekdays rejected on edit');
reset role;
select is((select md5(concat(
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.tasks t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_assignments t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_steps t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_occurrences t),
 (select jsonb_agg(to_jsonb(t) order by id)::text from public.task_occurrence_steps t)))),(select digest from b06_json_before),'invalid edits preserve all rows and timestamps');
set local role authenticated;
select ok((public.save_task_definition((select id from public.families where name='B06 family A'),(select id from public.tasks where title='Preparar mochila'),
 pg_temp.task_input()||jsonb_build_object('description',null,'weekdays',(select jsonb_agg(value::numeric+0.0) from jsonb_array_elements(pg_temp.task_input()->'weekdays'))))->'data'->'description')='null'::jsonb,'nullable description and integral JSON decimals remain valid');
reset role;

select is((select count(*)::integer from public.task_occurrences where task_id=(select id from public.tasks where title='Preparar mochila')),4,'two dates and two children in configurable seven-day horizon');
select is((select count(*)::integer from public.task_occurrence_steps),4,'each occurrence has independent step snapshot');
select is(public.refresh_task_occurrences((select id from public.families where name='B06 family A'))->>'data','0','rerun idempotent');
select is(jsonb_array_length(public.list_task_definitions((select id from public.families where name='B06 family A'),(select id from public.profiles where display_name='B06 child A'))->'data'),1,'guardian filters tasks by assigned child');
-- Freeze one completed and one active occurrence. They may not be changed by definition editing.
update public.task_occurrences set status='completed',confirmed_at=clock_timestamp() where id=(select id from public.task_occurrences order by scheduled_date,id limit 1);
update public.task_occurrences set status='in_progress',started_at=clock_timestamp() where id=(select id from public.task_occurrences where status='pending' order by scheduled_date,id limit 1);
select is(public.save_task_definition((select id from public.families where name='B06 family A'),(select id from public.tasks where title='Preparar mochila'),
 pg_temp.task_input()||jsonb_build_object('title','Mochila revisada','points',9,'recurrence','daily','weekdays',null,'steps',jsonb_build_array(jsonb_build_object('instruction','Revisar agenda','durationMinutes',null))))->>'ok','true','valid edit reconciles future');
select is((select count(*)::integer from public.task_occurrences where status in ('completed','in_progress') and points=4 and title='Preparar mochila'),2,'started/completed snapshots frozen');
select is((select count(*)::integer from public.task_occurrence_steps os join public.task_occurrences o on o.id=os.occurrence_id where o.status in ('completed','in_progress') and os.instruction='Separar cadernos'),2,'historical steps frozen');
select is((select count(*)::integer from public.task_occurrences where status='pending' and points=9 and title='Mochila revisada'),12,'remaining current/future opportunities reconciled');
-- Child identity cannot manage definitions, and RLS isolates sibling snapshots.
insert into private.profile_access(auth_user_id,profile_id,access_kind) select '20000000-0000-4000-8000-000000000003',id,'child_device' from public.profiles where display_name='B06 child A';
do $$ begin perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true); end $$;
select is(public.list_task_definitions((select id from public.families where name='B06 family A'),null)->>'error','forbidden','child cannot invoke management list');
set local role authenticated;
select is((select count(*)::integer from public.task_occurrences),7,'child RLS only own seven occurrences');
reset role;
do $$ begin perform set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true); end $$;
select is(public.archive_task_definition((select id from public.families where name='B06 family A'),(select id from public.tasks where title='Mochila revisada'))->>'ok','true','guardian archives task');
select is((select count(*)::integer from public.task_occurrences where status='pending'),0,'archive cancels only unstarted pending occurrences');
select is((select count(*)::integer from public.task_occurrences where status in ('completed','in_progress') and points=4),2,'archive preserves history without awarding points');
select * from finish();
rollback;
