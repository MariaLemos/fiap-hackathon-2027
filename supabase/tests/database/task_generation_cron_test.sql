-- S1-04: deterministic private scheduler tests. Only disposable fixtures.
begin;
set local search_path=public,extensions;
select plan(5);
-- Existing unrelated local fixtures must not enter this test's due queue.
update public.families set archived_at=clock_timestamp() where archived_at is null;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('34000000-0000-4000-8000-000000000001','cron-owner@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('34000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now()),
 ('34000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now()),
 ('34000000-0000-4000-8000-000000000004','cron-other@example.com',now(),false,'authenticated','authenticated',now(),now());
do $$
declare fam uuid; adult uuid; kid uuid; sibling uuid; other uuid; other_kid uuid;
 a uuid; b uuid; c uuid; archived uuid; g uuid; r uuid; v jsonb; task_input jsonb;
begin
 perform set_config('request.jwt.claim.sub','34000000-0000-4000-8000-000000000001',true);
 if public.create_family('Cron NYC','Cron guardian','America/New_York')->>'ok' is distinct from 'true' then raise exception 'cron family setup'; end if;
 select id into strict fam from public.families where name='Cron NYC';
 adult:=private.active_profile();
 perform public.create_child(fam,'Cron child'); perform public.create_child(fam,'Cron sibling');
 select id into strict kid from public.profiles where display_name='Cron child';
 select id into strict sibling from public.profiles where display_name='Cron sibling';
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values
 ('34000000-0000-4000-8000-000000000002',kid,'child_device'),
 ('34000000-0000-4000-8000-000000000003',sibling,'child_device');
 -- Fixed future dates deliberately exceed the save-time horizon.
 task_input:=jsonb_build_object('title','Cron individual','description',null,'category','routine','iconKey','book',
       'durationMinutes',5,'points',3,'confirmationMode','self','recurrence','daily','startsOn','2030-03-01','endsOn',null,
       'weekdays',null,'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(kid),
       'steps',jsonb_build_array(jsonb_build_object('instruction','Cron step','durationMinutes',2)));
 v:=public.save_task_definition(fam,null,task_input);
 if v->>'ok' is distinct from 'true' then raise exception 'cron individual setup'; end if;
 a:=(v->'data'->>'id')::uuid;
 v:=public.save_task_definition(fam,null,jsonb_set(task_input,'{title}','"Cron archived"'));
 if v->>'ok' is distinct from 'true' then raise exception 'cron archive setup'; end if;
 archived:=(v->'data'->>'id')::uuid;
 if public.archive_task_definition(fam,archived)->>'ok' is distinct from 'true' then raise exception 'cron archive'; end if;
 v:=public.save_group_task_template(fam,null,jsonb_set(task_input,'{title}','"Cron option B"'));
 if v->>'ok' is distinct from 'true' then raise exception 'cron option B'; end if;
 b:=(v->'data'->>'id')::uuid;
 v:=public.save_group_task_template(fam,null,jsonb_set(task_input,'{title}','"Cron option C"'));
 if v->>'ok' is distinct from 'true' then raise exception 'cron option C'; end if;
 c:=(v->'data'->>'id')::uuid;
 v:=public.save_task_group(fam,null,jsonb_build_object('title','Cron choice','mode','choose_one','recurrence','daily','startsOn','2030-03-01','endsOn',null,
   'weekdays',null,'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(kid,sibling),'itemTaskIds',jsonb_build_array(a,b,c)));
 if v->>'ok' is distinct from 'true' then raise exception 'cron choice setup'; end if;
 g:=(v->'data'->>'id')::uuid;
 v:=public.save_task_group(fam,null,jsonb_build_object('title','Cron order','mode','reorder','recurrence','daily','startsOn','2030-03-01','endsOn',null,
   'weekdays',null,'scheduledTime',null,'dayPeriod','afternoon','childIds',jsonb_build_array(kid),'itemTaskIds',jsonb_build_array(b,c)));
 if v->>'ok' is distinct from 'true' then raise exception 'cron order setup'; end if;
 r:=(v->'data'->>'id')::uuid;
 if public.set_my_task_overlap_preference(false)->>'ok' is distinct from 'true' then raise exception 'cron overlap preference'; end if;
 if (select count(*) from private.task_overlap_authorizations where family_id=fam and retired_at is null)<>1 then raise exception 'cron committed authorization missing'; end if;
 perform set_config('cron_test.authorization',(select jsonb_agg(to_jsonb(x) order by id)::text from private.task_overlap_authorizations x where family_id=fam),true);
 perform set_config('cron_test.family',fam::text,true); perform set_config('cron_test.kid',kid::text,true);
 perform set_config('cron_test.sibling',sibling::text,true); perform set_config('cron_test.task',a::text,true);
 perform set_config('cron_test.archived',archived::text,true); perform set_config('cron_test.choice',g::text,true);
 perform set_config('cron_test.order',r::text,true);
 perform set_config('request.jwt.claim.sub','34000000-0000-4000-8000-000000000004',true);
 if public.create_family('Cron SP','Cron other guardian','America/Sao_Paulo')->>'ok' is distinct from 'true' then raise exception 'cron other setup'; end if;
 select id into strict other from public.families where name='Cron SP';
 perform public.create_child(other,'Cron other child'); select id into strict other_kid from public.profiles where display_name='Cron other child';
 v:=public.save_task_definition(other,null,jsonb_set(jsonb_set(task_input,'{title}','"Cron other individual"'),'{childIds}',jsonb_build_array(other_kid)));
 if v->>'ok' is distinct from 'true' then raise exception 'cron other task'; end if;
 perform set_config('cron_test.other',other::text,true); perform set_config('cron_test.other_task',v->'data'->>'id',true);
 perform set_config('request.jwt.claim.sub','',true);
end $$;
select pass('fixture uses real guardian definitions, archived task, overlap authorization and disabled future duplication');
do $$
declare fam uuid:=current_setting('cron_test.family')::uuid; other uuid:=current_setting('cron_test.other')::uuid;
 a uuid:=current_setting('cron_test.task')::uuid; b uuid:=current_setting('cron_test.other_task')::uuid;
 p timestamptz:='2030-03-10 04:55:00+00'; first jsonb; second jsonb; again jsonb;
begin
 if exists(select 1 from public.task_occurrences where task_id in(a,b)) then raise exception 'fixture unexpectedly pre-generated'; end if;
 first:=private.run_task_generation_at(p,1);
 second:=private.run_task_generation_at(p,1);
 again:=private.run_task_generation_at(p,1);
 if first->>'succeeded' is distinct from '1' or second->>'succeeded' is distinct from '1' or again->>'processed' is distinct from '0' then raise exception 'bounded fairness or repeat failed'; end if;
 if (select last_successful_local_date from private.task_generation_schedule where family_id=fam) is distinct from date '2030-03-09'
    or (select last_successful_local_date from private.task_generation_schedule where family_id=other) is distinct from date '2030-03-10' then raise exception 'family local dates wrong'; end if;
 if (select count(*)=30 and min(scheduled_date)=date '2030-03-09' and max(scheduled_date)=date '2030-04-07' from public.task_occurrences where task_id=a and assignment_id is not null) is not true
    or (select count(*)=30 and min(scheduled_date)=date '2030-03-10' and max(scheduled_date)=date '2030-04-08' from public.task_occurrences where task_id=b and assignment_id is not null) is not true then raise exception 'inclusive prospective horizon wrong'; end if;
 if exists(select 1 from public.task_occurrences where task_id=current_setting('cron_test.archived')::uuid) then raise exception 'archived task fabricated'; end if;
 if (select count(*) from public.task_group_occurrences where group_id=current_setting('cron_test.choice')::uuid)<>60
    or exists(select 1 from public.task_occurrences where group_id=current_setting('cron_test.choice')::uuid) then raise exception 'choice alternatives fabricated'; end if;
 if (select count(*) from public.task_occurrences where group_id=current_setting('cron_test.order')::uuid)<>60 then raise exception 'reorder horizon not materialized'; end if;
 if (select jsonb_agg(to_jsonb(x) order by id) from private.task_overlap_authorizations x where family_id=fam) is distinct from current_setting('cron_test.authorization')::jsonb then raise exception 'scheduler rewrote committed authorization'; end if;
 if private.run_task_generation_at('2030-03-10 06:00:00+00',20)->>'succeeded' is distinct from '1'
    then raise exception 'local date crossing not detected'; end if;
 if private.run_task_generation_at('2030-03-10 08:00:00+00',20)->>'processed' is distinct from '0'
    then raise exception 'DST spring-forward repeated day'; end if;
end $$;
select pass('bounded fairness, 30 inclusive dates, IANA local midnight and DST, archive and committed overlap');
do $$
declare fam uuid:=current_setting('cron_test.family')::uuid; kid uuid:=current_setting('cron_test.kid')::uuid;
 sibling uuid:=current_setting('cron_test.sibling')::uuid; g uuid:=current_setting('cron_test.choice')::uuid;
 r uuid:=current_setting('cron_test.order')::uuid; session uuid; item uuid; chosen uuid; seq uuid[]; order_session uuid; frozen jsonb; order_before jsonb;
begin
 select id into strict session from public.task_group_occurrences where group_id=g and child_profile_id=kid and scheduled_date='2030-03-11';
 select id into item from public.task_group_items where group_id=g order by position limit 1;
 select id into strict order_session from public.task_group_occurrences where group_id=r and child_profile_id=kid and scheduled_date='2030-03-11';
 select array_agg(group_item_id order by position desc) into seq from public.task_occurrences where group_occurrence_id=order_session;
 perform set_config('request.jwt.claim.sub','34000000-0000-4000-8000-000000000003',true);
 if public.choose_my_group_item(session,item)->>'error' is distinct from 'forbidden' then raise exception 'sibling choice isolation'; end if;
 perform set_config('request.jwt.claim.sub','34000000-0000-4000-8000-000000000002',true);
 if public.choose_my_group_item(session,item)->>'ok' is distinct from 'true' or public.reorder_my_group(order_session,seq)->>'ok' is distinct from 'true' then raise exception 'child choice or order setup'; end if;
 select id into strict chosen from public.task_occurrences where group_occurrence_id=session and group_item_id=item;
 -- Synthetic historical execution state, equivalent to an already-started
 -- future fixture; the real execution RPC is exercised by B08/B10 tests.
 update public.task_occurrences set status='in_progress',started_at='2030-03-11 05:00:00+00',started_by=kid where id=chosen;
 select to_jsonb(o) into frozen from public.task_occurrences o where id=chosen;
 select jsonb_agg(to_jsonb(o) order by position) into order_before from public.task_occurrences o where group_occurrence_id=order_session;
 perform set_config('request.jwt.claim.sub','',true);
 if private.run_task_generation_at('2030-03-11 04:05:00+00',20)->>'succeeded' is distinct from '2' then raise exception 'next DST local date not generated'; end if;
 if (select to_jsonb(o) from public.task_occurrences o where id=chosen) is distinct from frozen
    or (select jsonb_agg(to_jsonb(o) order by position) from public.task_occurrences o where group_occurrence_id=order_session) is distinct from order_before
    or (select selected_item_id from public.task_group_occurrences where id=session) is distinct from item
    then raise exception 'selected choice, frozen execution or reorder changed'; end if;
 if exists(select 1 from public.task_occurrences o where o.group_id=g and o.child_profile_id=sibling) then raise exception 'sibling alternatives materialized'; end if;
 if exists(select 1 from public.points_history_entries h join public.profiles p on p.id=h.child_profile_id where p.child_family_id=fam)
    or exists(select 1 from public.points_wallets w join public.profiles p on p.id=w.child_profile_id where p.child_family_id=fam and w.balance<>0) then raise exception 'scheduler awarded points'; end if;
end $$;
select pass('choice, order, sibling isolation and frozen execution preserved across repeated materialization; no points');
do $$
declare fam uuid:=current_setting('cron_test.family')::uuid; a uuid:=current_setting('cron_test.task')::uuid;
 before_rows bigint; before_auth jsonb; result jsonb; denied boolean:=false;
begin
 -- Simulate a corrupted/missing prior authorization in a rolled-back fixture.
 update private.task_overlap_authorizations set retired_at=clock_timestamp() where family_id=fam and retired_at is null;
 select count(*) into before_rows from public.task_occurrences where task_id=a;
 select jsonb_agg(to_jsonb(x) order by id) into before_auth from private.task_overlap_authorizations x where family_id=fam;
 result:=private.run_task_generation_at('2030-03-12 04:05:00+00',20);
 if result->>'overlapConflicts' is distinct from '1' or result->>'succeeded' is distinct from '1'
    or (select count(*) from public.task_occurrences where task_id=a)<>before_rows
    or (select jsonb_agg(to_jsonb(x) order by id) from private.task_overlap_authorizations x where family_id=fam) is distinct from before_auth
    then raise exception 'unauthorized overlap not isolated'; end if;
 if private.run_task_generation_at('2030-03-12 04:10:00+00',20)->>'processed' is distinct from '0' then raise exception 'failure retry not bounded'; end if;
 -- Recovery of the original grant by an operator fixture, not the scheduler.
 update private.task_overlap_authorizations set retired_at=null where family_id=fam;
 if private.run_task_generation_at('2030-04-20 04:10:00+00',20)->>'succeeded' is distinct from '2' then raise exception 'missed-hour recovery failed'; end if;
 if (select max(scheduled_date) from public.task_occurrences where task_id=a and assignment_id is not null) is distinct from date '2030-05-19'
    or exists(select 1 from public.task_occurrences where task_id=a and assignment_id is not null and scheduled_date between date '2030-04-10' and date '2030-04-19')
    then raise exception 'recovery invented missed historical occurrences'; end if;
 if has_function_privilege('authenticated','private.run_task_generation()','EXECUTE')
    or has_function_privilege('anon','private.run_task_generation_at(timestamptz,integer)','EXECUTE')
    or has_function_privilege('service_role','private.run_task_generation_at(timestamptz,integer)','EXECUTE')
    or has_table_privilege('authenticated','private.task_generation_schedule','SELECT') then raise exception 'scheduler exposed'; end if;
 begin
  perform private.run_task_generation_at('2030-03-14 04:10:00+00',21);
 exception when others then denied:=true; end;
 if not denied then raise exception 'unbounded scheduler accepted'; end if;
end $$;
select pass('missing overlap authorization fails only that family; bounded retry, loss/recovery, private-only entry');
-- Fault injection occurs only in this disposable transaction; the sequence is
-- deliberately nontransactional so it proves the partial write was visible before
-- the scheduler's family subtransaction rolled back.
create temporary sequence cron_partial_failure_seen;
create function pg_temp.cron_family_snapshot(p_family uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object(
  'occurrences',(select jsonb_agg(to_jsonb(o) order by o.id) from public.task_occurrences o
    join public.profiles p on p.id=o.child_profile_id where p.child_family_id=p_family),
  'steps',(select jsonb_agg(to_jsonb(s) order by s.id) from public.task_occurrence_steps s
    join public.task_occurrences o on o.id=s.occurrence_id join public.profiles p on p.id=o.child_profile_id where p.child_family_id=p_family),
  'groups',(select jsonb_agg(to_jsonb(g) order by g.id) from public.task_group_occurrences g where g.family_id=p_family),
  'authorizations',(select jsonb_agg(to_jsonb(a) order by a.id) from private.task_overlap_authorizations a where a.family_id=p_family),
  'wallets',(select jsonb_agg(to_jsonb(w) order by w.child_profile_id) from public.points_wallets w
    join public.profiles p on p.id=w.child_profile_id where p.child_family_id=p_family),
  'history',(select jsonb_agg(to_jsonb(h) order by h.id) from public.points_history_entries h
    join public.profiles p on p.id=h.child_profile_id where p.child_family_id=p_family))
$$;
create function pg_temp.cron_fail_after_partial_generation() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.family_id=current_setting('cron_test.family')::uuid
    and new.group_id=current_setting('cron_test.choice')::uuid
    and new.scheduled_date=date '2030-05-20' then
  -- The scheduler finishes the individual-definition loop before entering the
  -- group loop. Both the new individual row and its step must exist here.
  if exists(select 1 from public.task_occurrences o
       join public.task_occurrence_steps s on s.occurrence_id=o.id
       where o.task_id=current_setting('cron_test.task')::uuid
         and o.assignment_id is not null and o.scheduled_date=date '2030-05-20'
         and o.child_profile_id=current_setting('cron_test.kid')::uuid
         and s.instruction='Cron step') then
   perform nextval('pg_temp.cron_partial_failure_seen'::regclass);
  end if;
  raise exception 'synthetic failure after individual generation';
 end if;
 return new;
end $$;
create trigger cron_test_fail_after_partial_generation before insert on public.task_group_occurrences
for each row execute function pg_temp.cron_fail_after_partial_generation();
do $$
declare fam uuid:=current_setting('cron_test.family')::uuid; other uuid:=current_setting('cron_test.other')::uuid;
 a uuid:=current_setting('cron_test.task')::uuid; b uuid:=current_setting('cron_test.other_task')::uuid;
 p timestamptz:='2030-04-21 04:10:00+00'; prior private.task_generation_schedule%rowtype;
 failed_snapshot jsonb; healthy_snapshot jsonb; result jsonb;
begin
 select * into strict prior from private.task_generation_schedule where family_id=fam;
 if prior.last_successful_local_date is distinct from date '2030-04-20'
    or prior.last_result is distinct from 'success'
    or exists(select 1 from public.task_occurrences where task_id in(a,b) and scheduled_date=date '2030-05-20')
    or exists(select 1 from public.task_group_occurrences where family_id=fam and scheduled_date=date '2030-05-20')
    then raise exception 'partial rollback fixture already generated'; end if;
 failed_snapshot:=pg_temp.cron_family_snapshot(fam);
 result:=private.run_task_generation_at(p,20);
 if (select is_called and last_value=1 from pg_temp.cron_partial_failure_seen) is not true
    then raise exception 'fault did not observe the new individual occurrence and step'; end if;
 if result->>'processed' is distinct from '2' or result->>'failed' is distinct from '1'
    or result->>'succeeded' is distinct from '1' or result->>'generated' is distinct from '1'
    or result->>'overlapConflicts' is distinct from '0' or result->>'busy' is distinct from '0'
    then raise exception 'partial generation failure not isolated'; end if;
 if pg_temp.cron_family_snapshot(fam) is distinct from failed_snapshot
    or not exists(select 1 from private.task_generation_schedule
       where family_id=fam and last_successful_local_date=prior.last_successful_local_date
         and last_attempt_at=p and last_result='failed' and last_generated=0)
    then raise exception 'failed family partial rows or successful cursor changed'; end if;
 if (select count(*) from public.task_occurrences where task_id=b and assignment_id is not null and scheduled_date=date '2030-05-20')<>1
    or not exists(select 1 from public.task_occurrences o join public.task_occurrence_steps s on s.occurrence_id=o.id
       where o.task_id=b and o.assignment_id is not null and o.scheduled_date=date '2030-05-20' and s.instruction='Cron step')
    or not exists(select 1 from private.task_generation_schedule where family_id=other
       and last_successful_local_date=date '2030-04-21' and last_attempt_at=p and last_result='success' and last_generated=1)
    then raise exception 'healthy family did not complete independently'; end if;
 healthy_snapshot:=pg_temp.cron_family_snapshot(other);
 perform set_config('cron_test.healthy_after_failure',healthy_snapshot::text,true);
end $$;
drop trigger cron_test_fail_after_partial_generation on public.task_group_occurrences;
do $$
declare fam uuid:=current_setting('cron_test.family')::uuid; other uuid:=current_setting('cron_test.other')::uuid;
 a uuid:=current_setting('cron_test.task')::uuid; p timestamptz:='2030-04-21 04:10:00+00'; result jsonb;
begin
 if private.run_task_generation_at(p+interval '54 minutes',20)->>'processed' is distinct from '0'
    or not exists(select 1 from private.task_generation_schedule where family_id=fam
       and last_successful_local_date=date '2030-04-20' and last_attempt_at=p and last_result='failed')
    then raise exception 'failed family retried before 55 minutes'; end if;
 result:=private.run_task_generation_at(p+interval '55 minutes',20);
 if result->>'processed' is distinct from '1' or result->>'succeeded' is distinct from '1'
    or result->>'failed' is distinct from '0'
    or not exists(select 1 from private.task_generation_schedule where family_id=fam
       and last_successful_local_date=date '2030-04-21' and last_attempt_at=p+interval '55 minutes' and last_result='success')
    or (select count(*) from public.task_occurrences where task_id=a and assignment_id is not null and scheduled_date=date '2030-05-20')<>1
    or (select count(*) from public.task_group_occurrences where group_id=current_setting('cron_test.choice')::uuid and scheduled_date=date '2030-05-20')<>2
    or (select count(*) from public.task_occurrences where group_id=current_setting('cron_test.order')::uuid and scheduled_date=date '2030-05-20')<>2
    or pg_temp.cron_family_snapshot(other) is distinct from current_setting('cron_test.healthy_after_failure')::jsonb
    or private.run_task_generation_at(p+interval '56 minutes',20)->>'processed' is distinct from '0'
    then raise exception 'failed family did not recover once after 55 minutes'; end if;
end $$;
select pass('real mid-family generation failure rolls back all partial rows, retains cursor, commits healthy family and retries once');
select * from finish();
rollback;
