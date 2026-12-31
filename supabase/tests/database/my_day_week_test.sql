-- B07 local read-only views: synthetic Auth, family roles, ISO weeks and immutable snapshots.
begin;
set local search_path=public,extensions;
select plan(24);
select ok(not has_function_privilege('anon','public.get_my_day()','EXECUTE'),'unauthenticated child day denied');
select ok(not has_function_privilege('anon','public.get_child_week(uuid,uuid,date)','EXECUTE'),'unauthenticated week denied');
select ok(not has_function_privilege('authenticated','private.calendar_occurrences(uuid,date,date)','EXECUTE'),'private arbitrary-child projection denied');
select ok(has_function_privilege('authenticated','public.get_my_day()','EXECUTE') and has_function_privilege('authenticated','public.get_child_week(uuid,uuid,date)','EXECUTE'),'public RPCs available only to authenticated role');
select is((select concat(local_date,'/',week_start,'/',week_end) from private.task_calendar_bounds('2027-01-04 01:00:00+00','America/Sao_Paulo')),'2027-01-03/2026-12-28/2027-01-03','UTC midnight remains Sunday in family zone');
select is((select concat(local_date,'/',week_start,'/',week_end) from private.task_calendar_bounds('2027-01-04 01:00:00+00','Pacific/Kiritimati')),'2027-01-04/2027-01-04/2027-01-10','same instant is Monday in another family zone');

insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('22000000-0000-4000-8000-000000000001','b07-owner-a@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('22000000-0000-4000-8000-000000000002','b07-owner-b@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now()),
 ('22000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now()),
 ('22000000-0000-4000-8000-000000000004',null,null,true,'authenticated','authenticated',now(),now()),
 ('22000000-0000-4000-8000-000000000005',null,null,true,'authenticated','authenticated',now(),now());
create function pg_temp.b07_task(p_child uuid,p_title text,p_tz text,p_time text default null) returns jsonb language sql as $$
 select jsonb_build_object('title',p_title,'description',null,'category','routine','iconKey','star',
   'durationMinutes',5,'points',2,'confirmationMode','self','recurrence','daily',
   'startsOn',(statement_timestamp() at time zone p_tz)::date-5,'endsOn',null,'weekdays',null,
   'scheduledTime',p_time,'dayPeriod',case when p_time is null then 'morning' else null end,
   'childIds',jsonb_build_array(p_child),'steps','[]'::jsonb)
$$;
do $$ declare fa uuid; fb uuid; ca uuid; cb uuid; cc uuid; ta uuid; tc uuid; local_a date; historical date;
begin
 perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B07 family A','B07 adult A','America/Sao_Paulo');
 select id into fa from public.families where name='B07 family A';
 perform public.create_child(fa,'B07 child A'); perform public.create_child(fa,'B07 child B');
 select id into ca from public.profiles where display_name='B07 child A';
 select id into cb from public.profiles where display_name='B07 child B';
 perform public.save_task_definition(fa,null,pg_temp.b07_task(ca,'Original A','America/Sao_Paulo','07:30'));
 select id into ta from public.tasks where family_id=fa and title='Original A';
 perform public.save_task_definition(fa,null,pg_temp.b07_task(ca,'Cancelled A','America/Sao_Paulo'));
 perform public.save_task_definition(fa,null,pg_temp.b07_task(cb,'Sibling B','America/Sao_Paulo'));
 local_a:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date; historical:=local_a-1;
 -- A pre-existing historical snapshot must survive definition edits.
 update public.task_occurrences set scheduled_date=historical,title='Historical A',status='completed',confirmed_at=clock_timestamp()
   where id=(select id from public.task_occurrences where task_id=ta order by scheduled_date desc limit 1);
 perform public.save_task_definition(fa,ta,pg_temp.b07_task(ca,'Updated A','America/Sao_Paulo','07:30'));
 update public.task_occurrences set status='cancelled' where task_id=(select id from public.tasks where family_id=fa and title='Cancelled A') and scheduled_date=local_a;
 perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000002',true);
 perform public.create_family('B07 family B','B07 adult B','Pacific/Kiritimati');
 select id into fb from public.families where name='B07 family B';
 perform public.create_child(fb,'B07 child C'); select id into cc from public.profiles where display_name='B07 child C';
 perform public.save_task_definition(fb,null,pg_temp.b07_task(cc,'Foreign C','Pacific/Kiritimati'));
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values
 ('22000000-0000-4000-8000-000000000003',ca,'child_device'),
 ('22000000-0000-4000-8000-000000000004',cb,'child_device');
 perform set_config('b07.fa',fa::text,true); perform set_config('b07.fb',fb::text,true);
 perform set_config('b07.ca',ca::text,true); perform set_config('b07.cb',cb::text,true); perform set_config('b07.cc',cc::text,true);
 perform set_config('b07.today',local_a::text,true);
 perform set_config('b07.monday',((select week_start from private.task_calendar_bounds(statement_timestamp(),'America/Sao_Paulo')))::text,true);
 perform set_config('b07.past_week',(historical-(extract(isodow from historical)::int-1))::text,true);
 perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000001',true);
end $$;
create temporary table b07_before as select md5(string_agg(row_to_json(o)::text,'' order by o.id)) as digest from public.task_occurrences o;
set local role authenticated;
select is(public.get_my_day()->>'error','forbidden','guardian cannot impersonate child day');
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid)->'data'->>'localDate',current_setting('b07.today'),'guardian default week uses family local day');
select ok((select (r->'data'->>'weekStart')=current_setting('b07.monday') and (r->'data'->>'weekEnd')=(current_setting('b07.monday')::date+6)::text
 and not exists(select 1 from jsonb_array_elements(r->'data'->'occurrences') o where (o->>'scheduledDate')::date not between current_setting('b07.monday')::date and current_setting('b07.monday')::date+6)
 from public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid,current_setting('b07.monday')::date) r),'exact explicit ISO Monday through Sunday, bounded rows');
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid,current_setting('b07.monday')::date+1)->>'error','validation_error','non-Monday explicit week rejected');
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.cc')::uuid)->>'error','forbidden','child from unrelated family denied');
select is(public.get_child_week(current_setting('b07.fb')::uuid,current_setting('b07.cc')::uuid)->>'error','forbidden','unrelated family denied');
select ok(exists(select 1 from jsonb_array_elements(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid,current_setting('b07.past_week')::date)->'data'->'occurrences') o
 where o->>'title'='Historical A' and o->>'status'='completed'),'historical weekly snapshot remains original, not current definition');
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000002',true); end $$;
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid)->>'error','forbidden','other guardian cannot read A');
select ok(not exists(select 1 from jsonb_array_elements(public.get_child_week(current_setting('b07.fb')::uuid,current_setting('b07.cc')::uuid)->'data'->'occurrences') o where o->>'title'<>'Foreign C')
 and public.get_child_week(current_setting('b07.fb')::uuid,current_setting('b07.cc')::uuid)->'data'->>'timezone'='Pacific/Kiritimati','other guardian sees only own child and timezone');
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000003',true); end $$;
select ok((select r->>'ok'='true' and r->'data'->>'localDate'=current_setting('b07.today') and jsonb_array_length(r->'data'->'occurrences')=2
 and exists(select 1 from jsonb_array_elements(r->'data'->'occurrences') o where o->>'status'='cancelled' and o->>'title'='Cancelled A')
 from public.get_my_day() r),'child day uses local day and includes cancelled snapshot status');
select ok(exists(select 1 from jsonb_array_elements(public.get_my_day()->'data'->'occurrences') o where o->>'title'='Updated A' and o->>'scheduledTime'='07:30'
 and o->'dayPeriod'='null'::jsonb and (o) ?& array['id','scheduledDate','scheduledTime','dayPeriod','title','category','iconKey','status','attemptId','attemptNumber'] and not exists(select 1 from jsonb_object_keys(o) as actual(key) where actual.key<>all(array['id','scheduledDate','scheduledTime','dayPeriod','title','category','iconKey','status','attemptId','attemptNumber'])) and (o->>'attemptId')::uuid is not null and o->>'attemptNumber'='1'),'strict snapshot DTO fields and HH:mm');
select ok(not exists(select 1 from jsonb_array_elements(public.get_my_day()->'data'->'occurrences') o where o->>'title' in ('Sibling B','Foreign C')),'child cannot see sibling or foreign opportunities');
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid)->>'error','forbidden','child cannot invoke guardian week');
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000004',true); end $$;
select ok((select jsonb_array_length(r->'data'->'occurrences')=1 and r->'data'->'occurrences'->0->>'title'='Sibling B' from public.get_my_day() r),'sibling sees only own day');
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000005',true); end $$;
select is(public.get_my_day()->>'error','forbidden','unpaired anonymous identity denied');
reset role;
update private.profile_access set revoked_at=clock_timestamp() where auth_user_id='22000000-0000-4000-8000-000000000003';
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000003',true); end $$;
set local role authenticated;
select is(public.get_my_day()->>'error','forbidden','revoked child JWT denied');
reset role;
update public.family_memberships set revoked_at=clock_timestamp() where family_id=current_setting('b07.fa')::uuid;
do $$ begin perform set_config('request.jwt.claim.sub','22000000-0000-4000-8000-000000000001',true); end $$;
set local role authenticated;
select is(public.get_child_week(current_setting('b07.fa')::uuid,current_setting('b07.ca')::uuid)->>'error','forbidden','revoked guardian membership denied');
reset role;
select is((select md5(string_agg(row_to_json(o)::text,'' order by o.id)) from public.task_occurrences o),(select digest from b07_before),'all reads and denials preserve occurrence snapshots, points and timestamps');
select * from finish();
rollback;
