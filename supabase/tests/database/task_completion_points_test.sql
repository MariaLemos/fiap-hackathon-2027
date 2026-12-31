-- B10 local-only completion and credit regression.
begin;
set local search_path=public,extensions;
select plan(114);
select ok(not has_table_privilege('authenticated','public.points_wallets','UPDATE')
 and not has_table_privilege('authenticated','public.points_history_entries','INSERT')
 and not has_table_privilege('authenticated','public.task_approvals','UPDATE'),'no direct mutation');
select ok(not has_function_privilege('anon','public.submit_my_task(uuid)','EXECUTE')
 and not has_function_privilege('authenticated','private.credit_completed_occurrence(uuid)','EXECUTE')
 and not has_function_privilege('authenticated','private.confirmation_summary(uuid)','EXECUTE')
 and not has_function_privilege('anon','private.confirmation_summary(uuid)','EXECUTE'),'no anon or private credit/provenance access');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('27000000-0000-4000-8000-000000000001','b10-owner@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('27000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now()),
 ('27000000-0000-4000-8000-000000000003','b10-other@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('27000000-0000-4000-8000-000000000004',null,null,true,'authenticated','authenticated',now(),now());
do $$
declare v_fam uuid; v_kid uuid; v_sib uuid; v_day date; v_reply jsonb; v_name text; v_mode text; v_pts int; v_oid uuid;
begin
 perform set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B10 family','Guardian B10','America/Sao_Paulo');
 select f.id into v_fam from public.families f where f.name='B10 family';
 perform set_config('b10.adult',private.active_profile()::text,true);
 perform public.create_child(v_fam,'B10 child','star'); perform public.create_child(v_fam,'B10 sibling');
 select p.id into v_kid from public.profiles p where p.display_name='B10 child';
 select p.id into v_sib from public.profiles p where p.display_name='B10 sibling';
 perform set_config('b10.family',v_fam::text,true); perform set_config('b10.child',v_kid::text,true);
 perform set_config('b10.sibling',v_sib::text,true);
 insert into private.profile_access(auth_user_id,profile_id,access_kind)
 values('27000000-0000-4000-8000-000000000002',v_kid,'child_device');
 v_day:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 for v_name,v_mode,v_pts in values ('self','self',3),('guardian','guardian',5),('direct','guardian',7),('zero','self',0),('retry','guardian',0),('retrycredit','guardian',4),('feedbacklimit','guardian',0),('pastsecond','guardian',0),('pastcancelled','guardian',0) loop
   v_reply:=public.save_task_definition(v_fam,null,jsonb_build_object('title','B10 '||v_name,'description',null,'category','routine','iconKey','book',
   'durationMinutes',5,'points',v_pts,'confirmationMode',v_mode,'recurrence','once','startsOn',v_day,
   'endsOn',null,'weekdays',null,'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(v_kid),
   'steps',jsonb_build_array(jsonb_build_object('instruction','Etapa A','durationMinutes',2))));
   if v_reply->>'ok' is distinct from 'true' then raise exception 'fixture task failed'; end if;
   select o.id into v_oid from public.task_occurrences o where o.child_profile_id=v_kid and o.title='B10 '||v_name;
   if v_oid is null then raise exception 'fixture occurrence missing'; end if;
   perform set_config('b10.'||v_name,v_oid::text,true);
 end loop;
 perform set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000003',true);
 perform public.create_family('B10 other family','Guardian other','America/Sao_Paulo');
 perform set_config('b10.other',private.active_profile()::text,true);
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values('27000000-0000-4000-8000-000000000004',v_sib,'child_device');
 perform set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
end $$;
select is((select balance from public.points_wallets where child_profile_id=current_setting('b10.child')::uuid),0::bigint,'new avatar overload child wallet initializes');
select is((select balance from public.points_wallets where child_profile_id=current_setting('b10.sibling')::uuid),0::bigint,'legacy overload initializes wallet');
set local role authenticated;
select is(public.get_points_wallet(current_setting('b10.child')::uuid)->'data'->>'balance','0','guardian own child wallet');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.get_points_wallet()->'data'->>'balance','0','child wallet inferred from session');
select is(public.get_points_wallet(current_setting('b10.sibling')::uuid)->>'error','forbidden','child cannot read sibling wallet');
select is(public.submit_my_task(current_setting('b10.self')::uuid)->>'error','invalid_state','cannot submit pending');
select is(public.start_my_task(current_setting('b10.self')::uuid)->>'ok','true','child starts');
select is(public.submit_my_task(current_setting('b10.self')::uuid)->>'error','invalid_state','unfinished steps reject submission');
select is(public.complete_my_task_step(current_setting('b10.self')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.self')::uuid))->>'ok','true','child completes required step');
select is(public.submit_my_task(current_setting('b10.self')::uuid)->'data'->>'status','completed','self submission completes');
select is(public.submit_my_task(current_setting('b10.self')::uuid)->'data'->>'status','completed','duplicate retry idempotent');
select is(public.get_points_wallet()->'data'->>'balance','3','one credit only');
select is((select count(*)::int from public.points_history_entries where task_occurrence_id=current_setting('b10.self')::uuid and actor_profile_id=current_setting('b10.child')::uuid),1,'credit records child actor');
select is((select count(*)::int from public.task_approvals where occurrence_id=current_setting('b10.self')::uuid),0,'no fictitious approval on self');
select is(public.approve_task(current_setting('b10.guardian')::uuid)->>'error','forbidden','child cannot approve');
select is(public.start_my_task(current_setting('b10.guardian')::uuid)->>'ok','true','start guardian required');
select is(public.complete_my_task_step(current_setting('b10.guardian')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.guardian')::uuid))->>'ok','true','guardian required step complete');
select is(public.submit_my_task(current_setting('b10.guardian')::uuid)->'data'->>'status','awaiting_approval','submission awaits approval');
select is(public.get_points_wallet()->'data'->>'balance','3','submission not credited');
select ok(not ((public.get_my_task(current_setting('b10.guardian')::uuid)->'data') ? 'confirmation'),'awaiting approval has no confirmation');
select is(public.start_my_task(current_setting('b10.zero')::uuid)->>'ok','true','zero-point task starts');
select is(public.complete_my_task_step(current_setting('b10.zero')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.zero')::uuid))->>'ok','true','zero-point step complete');
select is(public.submit_my_task(current_setting('b10.zero')::uuid)->'data'->>'status','completed','zero-point task completes');
select is((select count(*)::int from public.points_history_entries where task_occurrence_id=current_setting('b10.zero')::uuid),0,'no zero-value entry');
select is(public.get_my_task(current_setting('b10.zero')::uuid)->'data'->'confirmation'->>'actorName','B10 child','zero-point confirmation identifies actual child');
select is(public.get_my_task(current_setting('b10.zero')::uuid)->'data'->'confirmation'->>'actorKind','child','zero-point confirmation actor kind');
select is((public.get_my_task(current_setting('b10.zero')::uuid)->'data'->'confirmation'->>'confirmedAt')::timestamptz,(select confirmed_at from public.task_occurrences where id=current_setting('b10.zero')::uuid),'zero-point confirmation date equals stored authoritative date');
select is((select value->'confirmation'->>'actorName' from jsonb_array_elements(public.get_my_day()->'data'->'occurrences') where value->>'id'=current_setting('b10.zero')),'B10 child','daily read exposes zero-point provenance');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000003',true);
select is(public.approve_task(current_setting('b10.guardian')::uuid)->>'error','forbidden','unrelated guardian cannot approve');
select is(public.get_child_week(current_setting('b10.family')::uuid,current_setting('b10.child')::uuid)->>'error','forbidden','unrelated guardian cannot read provenance');
reset role;
insert into public.family_memberships(family_id,guardian_profile_id) values(current_setting('b10.family')::uuid,current_setting('b10.other')::uuid);
set local role authenticated;
select is(public.approve_task(current_setting('b10.guardian')::uuid)->'data'->>'status','completed','second authorized guardian approves');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is(public.approve_task(current_setting('b10.guardian')::uuid)->'data'->>'status','completed','repeat approval idempotent');
select is(public.approve_task(current_setting('b10.guardian')::uuid)->'data'->'confirmation'->>'actorName','Guardian other','retry by original guardian retains second approving guardian');
select is((select value->'confirmation'->>'actorName' from jsonb_array_elements(public.get_child_week(current_setting('b10.family')::uuid,current_setting('b10.child')::uuid)->'data'->'occurrences') where value->>'id'=current_setting('b10.guardian')),'Guardian other','weekly read distinguishes multiple guardians');
select is(public.complete_for_child(current_setting('b10.direct')::uuid)->'data'->>'status','completed','adult directly assists and confirms');
select is((select done_by from public.task_occurrence_steps where occurrence_id=current_setting('b10.direct')::uuid),current_setting('b10.adult')::uuid,'adult actor on assisted step');
select is(public.get_points_wallet(current_setting('b10.child')::uuid)->'data'->>'balance','15','wallet sum self+approved+assisted');
select is((select coalesce(sum(amount),0)::text from public.points_history_entries where child_profile_id=current_setting('b10.child')::uuid),'15','ledger reconciles');
select is(jsonb_array_length(public.get_points_history(current_setting('b10.child')::uuid)->'data'->'entries'),3,'history returns three credits');
-- Local transaction fixture: preserve real RPC-generated credit IDs/amounts,
-- but force a timestamp tie followed by an older entry to exercise keyset
-- pagination independently of clock resolution. Everything rolls back below.
reset role;
update public.points_history_entries
set created_at=case when task_occurrence_id=current_setting('b10.direct')::uuid
  then '2026-12-30T12:00:00Z'::timestamptz else '2026-12-31T12:00:00Z'::timestamptz end
where child_profile_id=current_setting('b10.child')::uuid
 and task_occurrence_id in (current_setting('b10.self')::uuid,current_setting('b10.guardian')::uuid,current_setting('b10.direct')::uuid);
select set_config('b10.expected_history_ids',(
 select jsonb_agg(id::text order by created_at desc,id desc)::text
 from public.points_history_entries where child_profile_id=current_setting('b10.child')::uuid),true);
set local role authenticated;
-- Page 1 by guardian, subsequent pages by the authorized child. Cursors are
-- the exact last entries returned by the preceding RPC, not reconstructed.
select set_config('b10.page1',(public.get_points_history(current_setting('b10.child')::uuid,1)->'data'->'entries')::text,true);
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select set_config('b10.page2',(public.get_points_history(null,1,
 (current_setting('b10.page1')::jsonb->0->>'createdAt')::timestamptz,
 (current_setting('b10.page1')::jsonb->0->>'id')::uuid)->'data'->'entries')::text,true);
select set_config('b10.page3',(public.get_points_history(null,1,
 (current_setting('b10.page2')::jsonb->0->>'createdAt')::timestamptz,
 (current_setting('b10.page2')::jsonb->0->>'id')::uuid)->'data'->'entries')::text,true);
select is(jsonb_array_length(current_setting('b10.page1')::jsonb),1,'first history page contains one credit');
select is(jsonb_array_length(current_setting('b10.page2')::jsonb),1,'cursor retains second credit with tied timestamp');
select is(jsonb_array_length(current_setting('b10.page3')::jsonb),1,'cursor crosses to older credit');
select is(jsonb_build_array(current_setting('b10.page1')::jsonb->0->>'id',
 current_setting('b10.page2')::jsonb->0->>'id',current_setting('b10.page3')::jsonb->0->>'id'),
 current_setting('b10.expected_history_ids')::jsonb,'all credit IDs exactly once in descending timestamp and UUID order');
select is(current_setting('b10.page1')::jsonb->0->>'createdAt',current_setting('b10.page2')::jsonb->0->>'createdAt','adjacent pages really share timestamp');
select ok((current_setting('b10.page3')::jsonb->0->>'createdAt')::timestamptz <
 (current_setting('b10.page2')::jsonb->0->>'createdAt')::timestamptz,'third page crosses timestamp boundary');
select is(jsonb_array_length(public.get_points_history(null,1,
 (current_setting('b10.page3')::jsonb->0->>'createdAt')::timestamptz,
 (current_setting('b10.page3')::jsonb->0->>'id')::uuid)->'data'->'entries'),0,'cursor after final credit yields empty page');
select is(public.get_points_history(null,1,
 (current_setting('b10.page1')::jsonb->0->>'createdAt')::timestamptz,null)->>'error','validation_error','cursor timestamp alone rejected');
select is(public.get_points_history(null,1,null,
 (current_setting('b10.page1')::jsonb->0->>'id')::uuid)->>'error','validation_error','cursor ID alone rejected');
select is(public.get_points_history(current_setting('b10.sibling')::uuid,1,
 (current_setting('b10.page1')::jsonb->0->>'createdAt')::timestamptz,
 (current_setting('b10.page1')::jsonb->0->>'id')::uuid)->>'error','forbidden','cursor cannot target sibling wallet');
select is(public.get_points_wallet()->'data'->>'balance','15','pagination does not change credit balance');
select is(public.get_my_task(current_setting('b10.guardian')::uuid)->'data'->'confirmation'->>'actorName','Guardian other','child sees named approving guardian');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000004',true);
select is(public.get_my_task(current_setting('b10.zero')::uuid)->>'error','forbidden','sibling cannot access confirmation');
reset role;
update public.family_memberships set revoked_at=now() where family_id=current_setting('b10.family')::uuid and guardian_profile_id=current_setting('b10.other')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000003',true);
select is(public.get_child_week(current_setting('b10.family')::uuid,current_setting('b10.child')::uuid)->>'error','forbidden','revoked guardian cannot read confirmation');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is((select value->'confirmation'->>'actorName' from jsonb_array_elements(public.get_child_week(current_setting('b10.family')::uuid,current_setting('b10.child')::uuid)->'data'->'occurrences') where value->>'id'=current_setting('b10.guardian')),'Guardian other','historical attribution survives issuer membership revocation');
-- Test-only date shift simulates a family-local day rollover without changing
-- the server clock or product schedule. Every subsequent action uses real RPCs.
reset role;
update public.task_occurrences set scheduled_date=scheduled_date-1 where id=current_setting('b10.retry')::uuid;
update public.task_occurrences set scheduled_date=scheduled_date-2 where id=current_setting('b10.pastsecond')::uuid;
update public.task_occurrences set scheduled_date=scheduled_date-3 where id=current_setting('b10.retrycredit')::uuid;
update public.task_occurrences set scheduled_date=scheduled_date-4,status='cancelled' where id=current_setting('b10.pastcancelled')::uuid;
select set_config('b10.retryDate',(select scheduled_date::text from public.task_occurrences where id=current_setting('b10.retry')::uuid),true);
select set_config('b10.secondDate',(select scheduled_date::text from public.task_occurrences where id=current_setting('b10.pastsecond')::uuid),true);
select ok(not has_function_privilege('authenticated','private.past_retry_occurrences(uuid,date)','EXECUTE')
 and not has_function_privilege('anon','private.past_retry_occurrences(uuid,date)','EXECUTE'),'private arbitrary-child retry projection denied');
set local role authenticated;
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.get_my_day()->'data'->'pastRetries','[]'::jsonb,'old pending and cancelled tasks are not generic carryover');
select is(public.start_my_task(current_setting('b10.pastsecond')::uuid)->>'ok','true','older retry fixture starts');
select is(public.complete_my_task_step(current_setting('b10.pastsecond')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.pastsecond')::uuid))->>'ok','true','older retry fixture step');
select is(public.get_my_day()->'data'->'pastRetries','[]'::jsonb,'first-attempt in-progress task is not carryover');
select set_config('b10.olderAttempt',(public.submit_my_task(current_setting('b10.pastsecond')::uuid)->'data'->>'attemptId'),true);
select is(public.get_my_day()->'data'->'pastRetries','[]'::jsonb,'old awaiting approval is not actionable carryover');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is(public.return_task_attempt(current_setting('b10.pastsecond')::uuid,current_setting('b10.olderAttempt')::uuid,'Revise primeiro')->'data'->>'status','returned','older occurrence returned for retry');
-- B10.2: independent per-item approval and immutable attempts.
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.start_my_task(current_setting('b10.retry')::uuid)->>'ok','true','retry fixture starts');
select is(public.complete_my_task_step(current_setting('b10.retry')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.retry')::uuid))->>'ok','true','retry fixture step completes');
select set_config('b10.firstAttempt',(public.get_my_task(current_setting('b10.retry')::uuid)->'data'->>'attemptId'),true);
select set_config('b10.stepBefore',(select jsonb_build_array(done_at,done_by)::text from public.task_occurrence_steps where occurrence_id=current_setting('b10.retry')::uuid),true);
select is(public.submit_my_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->'data'->>'status','awaiting_approval','first attempt submits');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,'   ')->>'error','validation_error','empty feedback rejected');
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,U&'\FEFF')->>'error','validation_error','BOM-only feedback rejected by canonical trim');
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,U&'\FEFF\00A0\202F\3000\0009')->>'error','validation_error','mixed Unicode whitespace feedback rejected');
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,U&'\FEFF'||repeat('é',501)||U&'\3000')->>'error','validation_error','feedback above 500 normalized Unicode characters rejected');
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,U&'\FEFF\00A0'||'Revise com calma'||U&'\202F\3000')->'data'->>'status','returned','normalized feedback requires current submitted attempt');
select is(public.return_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid,'Revise com calma')->>'ok','true','same return retry is idempotent');
select is((select count(*)::int from public.task_approvals where attempt_id=current_setting('b10.firstAttempt')::uuid and decision='return'),1,'one return record');
select is(public.approve_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->>'error','invalid_state','returned cannot be approved');
select is(public.get_points_wallet(current_setting('b10.child')::uuid)->'data'->>'balance','15','return has no point effect');
select is(public.resume_my_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->>'error','forbidden','guardian cannot resume child attempt');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.get_my_task(current_setting('b10.retry')::uuid)->'data'->'latestReturn'->>'feedback','Revise com calma','child reads constructive feedback');
select is((select jsonb_agg(v->>'id' order by n) from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') with ordinality as items(v,n)),
 jsonb_build_array(current_setting('b10.pastsecond'),current_setting('b10.retry')),'past retries are distinct and oldest-date first');
select ok((select v->>'status'='returned' and v->>'attemptId'=current_setting('b10.firstAttempt') and v->>'attemptNumber'='1'
 and v->>'scheduledDate'=current_setting('b10.retryDate') and v->'latestReturn'->>'feedback'='Revise com calma'
 from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') v where v->>'id'=current_setting('b10.retry')),'prior-day retry preserves date, token and feedback');
select ok(not exists(select 1 from jsonb_array_elements(public.get_my_day()->'data'->'occurrences') v where v->>'id' in (current_setting('b10.retry'),current_setting('b10.pastsecond'))),'no duplication in today list');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000004',true);
select is(public.get_my_day()->'data'->'pastRetries','[]'::jsonb,'sibling cannot see prior-date retries');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);

select is(public.resume_my_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->'data'->>'status','in_progress','explicit resume');
select set_config('b10.secondAttempt',(public.get_my_task(current_setting('b10.retry')::uuid)->'data'->>'attemptId'),true);
select isnt(current_setting('b10.firstAttempt'),current_setting('b10.secondAttempt'),'resumed attempt identity changed');
select ok((select v->>'status'='in_progress' and v->>'attemptId'=current_setting('b10.secondAttempt') and v->>'attemptNumber'='2'
 and v->>'scheduledDate'=current_setting('b10.retryDate') and v->'latestReturn'->>'feedback'='Revise com calma'
 from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') v where v->>'id'=current_setting('b10.retry')),'resumed past retry remains discoverable with fresh token and original date');
select is(public.get_my_day()->'data'->'pastRetries',public.get_my_day()->'data'->'pastRetries','reloading prior retries preserves stable snapshot order');

select is((select jsonb_build_array(done_at,done_by)::text from public.task_occurrence_steps where occurrence_id=current_setting('b10.retry')::uuid),current_setting('b10.stepBefore'),'completed step author and timestamp unchanged');
select is(public.submit_my_task(current_setting('b10.retry')::uuid)->>'error','conflict','legacy submit fails closed after return');
select is(public.submit_my_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->>'error','conflict','old submission cannot approve/submit new attempt');
select is(public.submit_my_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.secondAttempt')::uuid)->'data'->>'status','awaiting_approval','new attempt submits');
select ok(not exists(select 1 from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') v where v->>'id'=current_setting('b10.retry')),'resubmitted past retry leaves actionable list');

select is((select count(*)::int from public.task_attempt_submissions where occurrence_id=current_setting('b10.retry')::uuid),2,'both submissions remain immutable historical rows');
select is(public.start_my_task(current_setting('b10.retrycredit')::uuid)->>'ok','true','second independent item starts');
select is(public.complete_my_task_step(current_setting('b10.retrycredit')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.retrycredit')::uuid))->>'ok','true','independent item step');
select is((select jsonb_agg(v->>'id') from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') v),jsonb_build_array(current_setting('b10.pastsecond')),'old first-attempt in-progress and resubmitted retry omitted');

select set_config('b10.creditAttempt',(public.get_my_task(current_setting('b10.retrycredit')::uuid)->'data'->>'attemptId'),true);
select is(public.submit_my_task_attempt(current_setting('b10.retrycredit')::uuid,current_setting('b10.creditAttempt')::uuid)->>'ok','true','independent item submits');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is(public.approve_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.firstAttempt')::uuid)->>'error','conflict','stale item fails');
select is(public.approve_task(current_setting('b10.retry')::uuid)->>'error','conflict','legacy approval cannot target new attempt');
select is(public.approve_task_attempt(current_setting('b10.retrycredit')::uuid,current_setting('b10.creditAttempt')::uuid)->'data'->>'status','completed','next item succeeds independently of stale item');
select is(public.approve_task_attempt(current_setting('b10.retrycredit')::uuid,current_setting('b10.creditAttempt')::uuid)->>'ok','true','repeat successful approval idempotent');
select is(public.approve_task_attempt(current_setting('b10.retry')::uuid,current_setting('b10.secondAttempt')::uuid)->'data'->>'status','completed','explicit current attempt approves');
select is(public.get_points_wallet(current_setting('b10.child')::uuid)->'data'->>'balance','19','one independent positive credit plus zero-point retry');
select is((select count(*)::int from public.points_history_entries where task_occurrence_id=current_setting('b10.retrycredit')::uuid),1,'positive occurrence credited once');
select is((select count(*)::int from public.points_history_entries where task_occurrence_id=current_setting('b10.retry')::uuid),0,'zero occurrence no fictitious credit');
select ok(not has_table_privilege('authenticated','public.task_attempt_submissions','INSERT') and not has_table_privilege('authenticated','public.task_attempt_submissions','UPDATE'),'submission history has no client writes');

-- The 500-character boundary counts normalized Unicode characters, not bytes.
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.start_my_task(current_setting('b10.feedbacklimit')::uuid)->>'ok','true','feedback limit fixture starts');
select is(public.complete_my_task_step(current_setting('b10.feedbacklimit')::uuid,(select id from public.task_occurrence_steps where occurrence_id=current_setting('b10.feedbacklimit')::uuid))->>'ok','true','feedback limit fixture step');
select set_config('b10.limitAttempt',(public.submit_my_task(current_setting('b10.feedbacklimit')::uuid)->'data'->>'attemptId'),true);
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000001',true);
select is(public.return_task_attempt(current_setting('b10.feedbacklimit')::uuid,current_setting('b10.limitAttempt')::uuid,U&'\FEFF\00A0'||repeat('é',500)||U&'\3000')->'data'->'latestReturn'->>'feedback',repeat('é',500),'exact 500 normalized Unicode characters accepted and stored');
select is(public.return_task_attempt(current_setting('b10.feedbacklimit')::uuid,current_setting('b10.limitAttempt')::uuid,repeat('é',500))->>'ok','true','normalized boundary retry idempotent');
select is((select count(*)::int from public.task_approvals where attempt_id=current_setting('b10.limitAttempt')::uuid and decision='return'),1,'boundary retry creates no duplicate historical decision');
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is((select jsonb_agg(v->>'id') from jsonb_array_elements(public.get_my_day()->'data'->'pastRetries') v),jsonb_build_array(current_setting('b10.pastsecond')),'completed prior retry and current-day returned task omitted');
select ok(exists(select 1 from jsonb_array_elements(public.get_my_day()->'data'->'occurrences') v where v->>'id'=current_setting('b10.feedbacklimit') and v->>'status'='returned'),'current-day returned only in today list');
select is((select scheduled_date::text from public.task_occurrences where id=current_setting('b10.retry')::uuid),current_setting('b10.retryDate'),'original historical date survives resume, submission and approval');

reset role;
update private.profile_access set revoked_at=now() where auth_user_id='27000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','27000000-0000-4000-8000-000000000002',true);
select is(public.get_my_task(current_setting('b10.zero')::uuid)->>'error','forbidden','revoked child device cannot access confirmation');
select is(public.get_my_day()->>'error','forbidden','revoked child cannot read past retries');
reset role;
select * from finish();
rollback;
