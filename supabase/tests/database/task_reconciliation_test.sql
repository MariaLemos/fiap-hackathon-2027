-- B06 schedule edit restoration and temporal horizon, all fixtures rolled back.
begin;
set local search_path=public,extensions;
select plan(16);
update private.task_generation_policy set horizon_days=4;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
 values('21000000-0000-4000-8000-000000000001','pgtap-restore@example.com',clock_timestamp(),false,'authenticated','authenticated',now(),now());
do $$ begin
 perform set_config('request.jwt.claim.sub','21000000-0000-4000-8000-000000000001',true);
 perform public.create_family('Restore family','Restore guardian','Pacific/Kiritimati');
 perform public.create_child((select id from public.families where name='Restore family'),'Restore A');
 perform public.create_child((select id from public.families where name='Restore family'),'Restore B');
end $$;
create function pg_temp.restore_input() returns jsonb language sql as $$
 select jsonb_build_object('title','Restore task','description',null,'category','routine','iconKey','star',
 'durationMinutes',10,'points',4,'confirmationMode','guardian','recurrence','daily',
 'startsOn',(clock_timestamp() at time zone 'Pacific/Kiritimati')::date-2,'endsOn',null,'weekdays',null,
 'scheduledTime',null,'dayPeriod','morning','childIds',(select jsonb_agg(id) from public.profiles where display_name in ('Restore A','Restore B')),
 'steps',jsonb_build_array(jsonb_build_object('instruction','Original step','durationMinutes',5)))
$$;
select is(public.save_task_definition((select id from public.families where name='Restore family'),null,pg_temp.restore_input())->>'ok','true','create local task');
create temporary table restore_original as select o.id,o.child_profile_id,o.scheduled_date,o.assignment_id from public.task_occurrences o join public.tasks t on t.id=o.task_id where t.title='Restore task';
select is((select min(scheduled_date)::text from restore_original),((clock_timestamp() at time zone 'Pacific/Kiritimati')::date)::text,'family local date bounds generation, no past reconstruction');
-- One intentional cancellation remains cancelled even after eligible again.
update public.task_occurrences set status='cancelled' where id=(select o.id from restore_original o join public.profiles p on p.id=o.child_profile_id where p.display_name='Restore A' order by scheduled_date desc limit 1);
-- A completed step alone must freeze the snapshot, even with a pending status.
update public.task_occurrence_steps set done_at=clock_timestamp(),done_by=(select id from public.profiles where display_name='Restore guardian')
 where occurrence_id=(select o.id from restore_original o join public.profiles p on p.id=o.child_profile_id where p.display_name='Restore B' order by scheduled_date desc limit 1);
select is(public.save_task_definition((select id from public.families where name='Restore family'),(select id from public.tasks where title='Restore task'),
 pg_temp.restore_input()||jsonb_build_object('recurrence','once','startsOn',(clock_timestamp() at time zone 'Pacific/Kiritimati')::date,'childIds',(select jsonb_agg(id) from public.profiles where display_name='Restore A')))->>'ok','true','remove dates and child');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id where o.status='cancelled' and o.cancellation_reason='schedule_edit'),5,'mark schedule edit cancellations only');
select is(public.save_task_definition((select id from public.families where name='Restore family'),(select id from public.tasks where title='Restore task'),
 pg_temp.restore_input()||jsonb_build_object('points',9,'steps',jsonb_build_array(jsonb_build_object('instruction','New step','durationMinutes',6))))->>'ok','true','reintroduce dates and child');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id where o.status='pending' and o.cancellation_reason is null and o.points=9),6,'same opportunity IDs restored to pending with current snapshots');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id where o.status='cancelled' and o.cancellation_reason is null),1,'intentional cancellation is not restored');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id where o.status='pending' and o.points=4),1,'step-done snapshot remains frozen');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id where o.child_profile_id=(select id from public.profiles where display_name='Restore B') and o.points=9 and o.assignment_id<>old.assignment_id),3,'reintroduced child uses current assignment without duplicate occurrence IDs');
select is((select count(*)::int from public.task_occurrences o join restore_original old on old.id=o.id),8,'one opportunity per child/date retained');
-- Private synthetic clock advances the horizon by one local date; public RPC does not accept a clock.
select is(private.reconcile_task((select id from public.tasks where title='Restore task'),4,(clock_timestamp() at time zone 'Pacific/Kiritimati')::date+1),2,'advance horizon creates only new future date for both children');
select is(private.reconcile_task((select id from public.tasks where title='Restore task'),4,(clock_timestamp() at time zone 'Pacific/Kiritimati')::date+1),0,'same-day extension idempotent');
-- Actor-only metadata is enough to freeze all snapshot fields, including
-- adding a new step position. Times and status still indicate pending.
create temporary table actor_frozen as
 select o.id as occurrence_id, os.id as step_id, os.instruction, row_number() over(order by o.id) as n
 from public.task_occurrences o join restore_original old on old.id=o.id
 join public.task_occurrence_steps os on os.occurrence_id=o.id
 where o.status='pending' and o.points=9 and os.done_at is null
 order by o.id limit 3;
update public.task_occurrences o set
 started_by=case when f.n=1 then (select id from public.profiles where display_name='Restore guardian') else null end,
 submitted_by=case when f.n=2 then (select id from public.profiles where display_name='Restore guardian') else null end,
 confirmed_by=case when f.n=3 then (select id from public.profiles where display_name='Restore guardian') else null end
 from actor_frozen f where o.id=f.occurrence_id;
select is(public.save_task_definition((select id from public.families where name='Restore family'),(select id from public.tasks where title='Restore task'),
 pg_temp.restore_input()||jsonb_build_object('points',9,'steps',jsonb_build_array(jsonb_build_object('instruction','New step','durationMinutes',6),jsonb_build_object('instruction','Second step','durationMinutes',2))))->>'ok','true','edit adds a step to eligible opportunities');
select is((select count(*)::int from public.task_occurrence_steps os join actor_frozen f on f.occurrence_id=os.occurrence_id),3,'actor-only pending snapshots never gain an additional step');
select is((select count(*)::int from public.task_occurrence_steps os join actor_frozen f on f.occurrence_id=os.occurrence_id and f.step_id=os.id and f.instruction=os.instruction),3,'actor-only existing step IDs and instructions remain frozen');
select ok(exists(select 1 from public.task_occurrence_steps os join public.task_occurrences o on o.id=os.occurrence_id where o.task_id=(select id from public.tasks where title='Restore task') and o.status='pending' and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and os.instruction='Second step'),'eligible unstarted snapshots do gain the second step');
select * from finish();
rollback;
