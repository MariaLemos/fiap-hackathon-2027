-- B09 child choice/reorder regression fixture; no remote data.
begin;
set local search_path=public,extensions;
select plan(45);
select ok(exists(
 select 1 from pg_index i join pg_class c on c.oid=i.indexrelid join pg_am a on a.oid=c.relam
 where i.indrelid='public.task_occurrences'::regclass and c.relname='task_occurrence_group_date_idx'
 and i.indisvalid and i.indisready and a.amname='btree' and i.indnkeyatts=2
 and pg_get_indexdef(i.indexrelid,1,true)='group_id'
 and pg_get_indexdef(i.indexrelid,2,true)='scheduled_date'
 and pg_get_expr(i.indpred,i.indrelid,true)='group_id IS NOT NULL'
),'group-wide reconciliation has group/date access path including cancelled history');
select ok(not has_table_privilege('authenticated','public.task_group_occurrences','SELECT') and not has_table_privilege('authenticated','public.task_group_occurrences','UPDATE'),'group session snapshots only through scoped RPC');
select ok(not has_function_privilege('anon','public.get_my_choices()','EXECUTE') and not has_function_privilege('authenticated','private.materialize_group_item(uuid,uuid,integer)','EXECUTE'),'no anonymous or private materializer access');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('24000000-0000-4000-8000-000000000001','b09-owner@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('24000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now()),
 ('24000000-0000-4000-8000-000000000003',null,null,true,'authenticated','authenticated',now(),now()),
 ('24000000-0000-4000-8000-000000000004',null,null,true,'authenticated','authenticated',now(),now());
do $$
declare fam uuid; adult uuid; child uuid; sibling uuid; day date; a uuid; b uuid; c uuid; grp uuid; ga uuid; session uuid; item uuid;
begin
 perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B09 family','B09 guardian','America/Sao_Paulo');
 select id into fam from public.families where name='B09 family';
 adult:=private.active_profile();
 perform public.create_child(fam,'B09 child'); perform public.create_child(fam,'B09 sibling');
 select id into child from public.profiles where display_name='B09 child';
 select id into sibling from public.profiles where display_name='B09 sibling';
 day:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Leitura','routine','book',5,3,'self','once',day,'morning',adult) returning id into a;
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Desenhar','routine','star',6,4,'self','once',day,'morning',adult) returning id into b;
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Arrumar','routine','home',7,5,'guardian','once',day,'morning',adult) returning id into c;
 insert into public.task_steps(task_id,position,instruction,duration_minutes) values(a,1,'Abrir livro',2);
 -- Isolated setup of immutable snapshots; production guardian RPC tested separately.
 insert into public.task_groups(family_id,title,mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Escolher uma','choose_one','once',day,'morning',adult) returning id into grp;
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,a,1) returning id into item;
 perform set_config('b09.item_a',item::text,true);
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,b,2) returning id into item;
 perform set_config('b09.item_b',item::text,true);
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,c,3) returning id into item;
 perform set_config('b09.item_c',item::text,true);
 insert into public.task_group_assignments(group_id,family_id,child_profile_id,starts_on,created_by)
 values(grp,fam,child,day,adult) returning id into ga;
 insert into public.task_group_occurrences(group_assignment_id,group_id,family_id,child_profile_id,scheduled_date,day_period,title,mode,items_snapshot)
 values(ga,grp,fam,child,day,'morning','Escolher uma','choose_one',private.group_item_snapshot(grp)) returning id into session;
 perform set_config('b09.choice',session::text,true);
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Mochila','routine','book',5,3,'self','once',day,'afternoon',adult) returning id into a;
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Mesa','routine','star',6,4,'self','once',day,'afternoon',adult) returning id into b;
 insert into public.tasks(family_id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Sapatos','routine','home',7,5,'guardian','once',day,'afternoon',adult) returning id into c;
 insert into public.task_groups(family_id,title,mode,recurrence,starts_on,day_period,created_by)
 values(fam,'Minha ordem','reorder','once',day,'afternoon',adult) returning id into grp;
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,a,1) returning id into item;
 perform set_config('b09.reorder_a',item::text,true);
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,b,2) returning id into item;
 perform set_config('b09.reorder_b',item::text,true);
 insert into public.task_group_items(group_id,family_id,task_id,position) values(grp,fam,c,3) returning id into item;
 perform set_config('b09.reorder_c',item::text,true);
 insert into public.task_group_assignments(group_id,family_id,child_profile_id,starts_on,created_by)
 values(grp,fam,child,day,adult) returning id into ga;
 insert into public.task_group_occurrences(group_assignment_id,group_id,family_id,child_profile_id,scheduled_date,day_period,title,mode,items_snapshot)
 values(ga,grp,fam,child,day,'afternoon','Minha ordem','reorder',private.group_item_snapshot(grp)) returning id into session;
 perform set_config('b09.reorder',session::text,true);
 perform private.materialize_group_item(session,current_setting('b09.reorder_a')::uuid);
 perform private.materialize_group_item(session,current_setting('b09.reorder_b')::uuid);
 perform private.materialize_group_item(session,current_setting('b09.reorder_c')::uuid);
 insert into private.profile_access(auth_user_id,profile_id,access_kind) values
 ('24000000-0000-4000-8000-000000000002',child,'child_device'),
 ('24000000-0000-4000-8000-000000000003',sibling,'child_device');
 perform set_config('b09.child',child::text,true);
end $$;
set local role authenticated;
select is(public.get_my_choices()->>'error','forbidden','guardian cannot impersonate child choice');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000002',true); end $$;
select is(jsonb_array_length(public.get_my_choices()->'data'->'groups'),2,'own child sees two group opportunities');
select is((select count(*)::int from public.task_occurrences where group_occurrence_id=current_setting('b09.choice')::uuid),0,'unselected alternatives not obligations');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.reorder_a')::uuid)->>'error','forbidden','wrong group item denied');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_a')::uuid)->'data'->>'selectedItemId',current_setting('b09.item_a'),'first choice persists');
select is((select count(*)::int from public.task_occurrences where group_occurrence_id=current_setting('b09.choice')::uuid and status='pending'),1,'only chosen option materialized');
do $$ begin perform set_config('b09.first_occurrence',(select id from public.task_occurrences where group_occurrence_id=current_setting('b09.choice')::uuid)::text,true); end $$;
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_b')::uuid)->>'error','conflict','stale first choice cannot replace winner');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_a')::uuid)->>'ok','true','same choice retry idempotent');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_b')::uuid,current_setting('b09.item_a')::uuid)->'data'->>'selectedItemId',current_setting('b09.item_b'),'deliberate pre-start switch replaces choice');
select ok((select status='cancelled' and cancellation_reason='choice_changed' and started_at is null and confirmed_at is null from public.task_occurrences where id=current_setting('b09.first_occurrence')::uuid),'previous choice cancelled without execution');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_a')::uuid,current_setting('b09.item_b')::uuid)->'data'->'items'->0->>'occurrenceId',current_setting('b09.first_occurrence'),'switch back restores identical opportunity ID');
-- Intentional cancellation has no system-restoration provenance.
reset role;
update public.task_occurrences set cancellation_reason=null where group_occurrence_id=current_setting('b09.choice')::uuid
 and group_item_id=current_setting('b09.item_b')::uuid and status='cancelled';
set local role authenticated;
select ok((select g->>'selectedItemId'=current_setting('b09.item_a') and
 (select count(*)=1 from jsonb_array_elements(g->'items') i where i->>'id'=current_setting('b09.item_b') and i->>'status'='cancelled' and
 i->>'occurrenceId'=(select id::text from public.task_occurrences where group_occurrence_id=current_setting('b09.choice')::uuid and group_item_id=current_setting('b09.item_b')::uuid)) and
 (select count(*)=1 from jsonb_array_elements(g->'items') i where i->>'id'=current_setting('b09.item_c') and i->'occurrenceId'='null'::jsonb and i->'status'='null'::jsonb)
 from jsonb_array_elements(public.get_my_choices()->'data'->'groups') g where g->>'id'=current_setting('b09.choice')),
 'unselected deliberate cancellation is visible as history, not an available option');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_b')::uuid,current_setting('b09.item_a')::uuid)->>'error','invalid_state','intentional cancellation cannot be selected');
select ok((select status='pending' from public.task_occurrences where id=current_setting('b09.first_occurrence')::uuid)
 and (select status='cancelled' and cancellation_reason is null from public.task_occurrences where group_occurrence_id=current_setting('b09.choice')::uuid and group_item_id=current_setting('b09.item_b')::uuid),'rejected selection preserves current opportunity and cancelled history');
select is(public.start_my_task(current_setting('b09.first_occurrence')::uuid)->'data'->>'status','in_progress','chosen item executes real B08 RPC');
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_b')::uuid,current_setting('b09.item_a')::uuid)->>'error','invalid_state','started selection frozen');
select is(public.reorder_my_group(current_setting('b09.reorder')::uuid,array[current_setting('b09.reorder_b')::uuid,current_setting('b09.reorder_a')::uuid])->>'error','validation_error','missing pending item rejected');
select is(public.reorder_my_group(current_setting('b09.reorder')::uuid,array[current_setting('b09.reorder_c')::uuid,current_setting('b09.reorder_b')::uuid,current_setting('b09.reorder_a')::uuid])->'data'->'items'->0->>'id',current_setting('b09.reorder_c'),'reorder persists exact pending sequence');
-- Removing and reassigning an untouched child's existing slot must not reset their chosen sequence.
reset role;
do $$ declare target public.task_group_occurrences%rowtype; draft jsonb; expected jsonb;
begin
 select * into strict target from public.task_group_occurrences where id=current_setting('b09.reorder')::uuid;
 draft:=private.task_group_summary(target.group_id);
 select jsonb_agg(jsonb_build_array(id,group_item_id,position) order by position) into expected
 from public.task_occurrences where group_occurrence_id=target.id and status='pending';
 perform set_config('b09.reorder_draft',draft::text,true);
 perform set_config('b09.reorder_group',target.group_id::text,true);
 perform set_config('b09.reorder_family',target.family_id::text,true);
 perform set_config('b09.reorder_expected',expected::text,true);
 perform set_config('b09.sibling',(select id from public.profiles where display_name='B09 sibling')::text,true);
 perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000001',true);
end $$;
set local role authenticated;
select is(public.save_task_group(current_setting('b09.reorder_family')::uuid,current_setting('b09.reorder_group')::uuid,
 jsonb_set(current_setting('b09.reorder_draft')::jsonb,'{childIds}',jsonb_build_array(current_setting('b09.sibling'))))->>'ok','true','guardian removes untouched child assignment');
reset role;
select is((select count(*)::integer from public.task_occurrences where group_occurrence_id=current_setting('b09.reorder')::uuid and status='cancelled' and cancellation_reason='group_schedule_edit'),3,'removal cancels only untouched opportunities');
set local role authenticated;
select is(public.save_task_group(current_setting('b09.reorder_family')::uuid,current_setting('b09.reorder_group')::uuid,
 current_setting('b09.reorder_draft')::jsonb)->>'ok','true','guardian restores unchanged group assignment');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000002',true); end $$;
select is((select jsonb_agg(jsonb_build_array(id,group_item_id,position) order by position) from public.task_occurrences
 where group_occurrence_id=current_setting('b09.reorder')::uuid and status='pending'),
 current_setting('b09.reorder_expected')::jsonb,'restored opportunities preserve IDs and selected sequence');
select ok((select count(*)=3 and bool_and(started_at is null and confirmed_at is null) from public.task_occurrences
 where group_occurrence_id=current_setting('b09.reorder')::uuid),'restored opportunities retain untouched execution state');
-- Sibling's removed assignment holds a system-cancelled session. One item is
-- subsequently intentionally cancelled; restoring the assignment must restore
-- only the other two without rewriting the intentional cancellation.
reset role;
do $$ declare s uuid; o uuid; begin
 select id into strict s from public.task_group_occurrences where group_id=current_setting('b09.reorder_group')::uuid
 and child_profile_id=current_setting('b09.sibling')::uuid;
 select id into strict o from public.task_occurrences where group_occurrence_id=s and group_item_id=current_setting('b09.reorder_a')::uuid;
 update public.task_occurrences set cancellation_reason=null where id=o and status='cancelled';
 perform set_config('b09.sibling_session',s::text,true);
 perform set_config('b09.intentional',o::text,true);
end $$;
select throws_ok(format('select private.materialize_group_item(%L::uuid,%L::uuid)',current_setting('b09.sibling_session'),current_setting('b09.reorder_a')),'P0001','group occurrence not eligible','private materializer fails closed for NULL provenance');
select set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select is(public.save_task_group(current_setting('b09.reorder_family')::uuid,current_setting('b09.reorder_group')::uuid,
 jsonb_set(current_setting('b09.reorder_draft')::jsonb,'{childIds}',jsonb_build_array(current_setting('b09.child'),current_setting('b09.sibling'))))->>'ok','true','guardian reassigns sibling without reviving intentional history');
select ok((select status='cancelled' and cancellation_reason is null from public.task_occurrences where id=current_setting('b09.intentional')::uuid),'same intentional occurrence stays cancelled');
select is((select count(*)::int from public.task_occurrences where group_occurrence_id=current_setting('b09.sibling_session')::uuid and status='pending'),2,'only eligible schedule-cancelled sibling opportunities restored');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000002',true); end $$;
do $$ begin perform set_config('b09.reorder_started',(select id from public.task_occurrences where group_occurrence_id=current_setting('b09.reorder')::uuid and position=1)::text,true); end $$;
select is(public.start_my_task(current_setting('b09.reorder_started')::uuid)->>'ok','true','reorder item starts through B08');
select is(public.reorder_my_group(current_setting('b09.reorder')::uuid,array[current_setting('b09.reorder_a')::uuid,current_setting('b09.reorder_b')::uuid])->'data'->'items'->0->>'id',current_setting('b09.reorder_c'),'started position never moves');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000003',true); end $$;
select is(public.choose_my_group_item(current_setting('b09.choice')::uuid,current_setting('b09.item_a')::uuid)->>'error','forbidden','sibling choice denied');
-- Exercise a selected historical cancellation through actual guardian save,
-- sibling child selection and authorized read without changing choice policy.
reset role;
do $$ declare target public.task_group_occurrences%rowtype; draft jsonb;
begin
 select * into strict target from public.task_group_occurrences where id=current_setting('b09.choice')::uuid;
 draft:=private.task_group_summary(target.group_id);
 perform set_config('b09.choose_group',target.group_id::text,true);
 perform set_config('b09.choose_draft',draft::text,true);
 perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000001',true);
end $$;
set local role authenticated;
select is(public.save_task_group(current_setting('b09.reorder_family')::uuid,current_setting('b09.choose_group')::uuid,
 jsonb_set(current_setting('b09.choose_draft')::jsonb,'{childIds}',jsonb_build_array(current_setting('b09.child'),current_setting('b09.sibling'))))->>'ok','true','guardian adds sibling choice opportunity');
reset role;
do $$ begin
 perform set_config('b09.sibling_choice',(select id from public.task_group_occurrences where group_id=current_setting('b09.choose_group')::uuid and child_profile_id=current_setting('b09.sibling')::uuid)::text,true);
 perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000003',true);
end $$;
set local role authenticated;
select is(public.choose_my_group_item(current_setting('b09.sibling_choice')::uuid,current_setting('b09.item_a')::uuid)->>'ok','true','sibling selects own option');
reset role;
do $$ declare oid uuid; begin
 select id into strict oid from public.task_occurrences where group_occurrence_id=current_setting('b09.sibling_choice')::uuid and group_item_id=current_setting('b09.item_a')::uuid;
 update public.task_occurrences set status='cancelled',cancellation_reason=null where id=oid;
 perform set_config('b09.sibling_choice_cancelled',oid::text,true);
end $$;
set local role authenticated;
select ok((select g->>'selectedItemId'=current_setting('b09.item_a') and
 (select count(*)=1 from jsonb_array_elements(g->'items') i where i->>'id'=current_setting('b09.item_a')
 and i->>'occurrenceId'=current_setting('b09.sibling_choice_cancelled') and i->>'status'='cancelled') and
 (select count(*)=2 from jsonb_array_elements(g->'items') i where i->>'id'<>current_setting('b09.item_a')
 and i->'occurrenceId'='null'::jsonb and i->'status'='null'::jsonb)
 from jsonb_array_elements(public.get_my_choices()->'data'->'groups') g where g->>'id'=current_setting('b09.sibling_choice')),
 'selected intentional cancellation retains ID/status and alternatives remain unmaterialized');
select is(public.choose_my_group_item(current_setting('b09.sibling_choice')::uuid,current_setting('b09.item_a')::uuid,current_setting('b09.item_a')::uuid)->>'error','invalid_state','cancelled selected option cannot restart');
select is(public.choose_my_group_item(current_setting('b09.sibling_choice')::uuid,current_setting('b09.item_b')::uuid,current_setting('b09.item_a')::uuid)->>'error','invalid_state','cancelled selection does not authorize a new option');
select ok((select count(*)=1 and bool_and(id=current_setting('b09.sibling_choice_cancelled')::uuid and status='cancelled' and cancellation_reason is null) from public.task_occurrences where group_occurrence_id=current_setting('b09.sibling_choice')::uuid),'cancelled selected occurrence remains unchanged');
-- A guardian may reorder the template before execution even if a selected
-- opportunity is intentionally cancelled. The choice list uses snapshot order,
-- while the historical occurrence keeps its original position and cancellation.
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000001',true); end $$;
select is(public.save_task_group(current_setting('b09.reorder_family')::uuid,current_setting('b09.choose_group')::uuid,
 jsonb_set(jsonb_set(current_setting('b09.choose_draft')::jsonb,'{childIds}',jsonb_build_array(current_setting('b09.child'),current_setting('b09.sibling'))),
 '{itemTaskIds}',jsonb_build_array(current_setting('b09.choose_draft')::jsonb->'itemTaskIds'->1,current_setting('b09.choose_draft')::jsonb->'itemTaskIds'->0,current_setting('b09.choose_draft')::jsonb->'itemTaskIds'->2)))->>'ok','true','guardian reorders template containing cancelled selection');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000003',true); end $$;
select ok((select g->>'selectedItemId'=current_setting('b09.item_a') and
 g->'items'->0->>'id'=current_setting('b09.item_b') and g->'items'->0->>'position'='1' and
 g->'items'->1->>'id'=current_setting('b09.item_a') and g->'items'->1->>'position'='2' and
 g->'items'->1->>'occurrenceId'=current_setting('b09.sibling_choice_cancelled') and g->'items'->1->>'status'='cancelled' and
 g->'items'->2->>'id'=current_setting('b09.item_c') and g->'items'->2->>'position'='3' and
 g->'items'->0->'occurrenceId'='null'::jsonb and g->'items'->0->'status'='null'::jsonb and
 g->'items'->2->'occurrenceId'='null'::jsonb and g->'items'->2->'status'='null'::jsonb
 from jsonb_array_elements(public.get_my_choices()->'data'->'groups') g where g->>'id'=current_setting('b09.sibling_choice')),
 'choose-one uses consecutive snapshot positions after template reorder');
select ok((select position=1 and status='cancelled' and cancellation_reason is null from public.task_occurrences where id=current_setting('b09.sibling_choice_cancelled')::uuid),
 'cancelled occurrence retains original historical position');
select is(public.choose_my_group_item(current_setting('b09.sibling_choice')::uuid,current_setting('b09.item_b')::uuid,current_setting('b09.item_a')::uuid)->>'error','invalid_state','template reorder keeps cancelled selection locked');
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000004',true); end $$;
select is(public.get_my_choices()->>'error','forbidden','unpaired child denied');
reset role;
update private.profile_access set revoked_at=clock_timestamp() where auth_user_id='24000000-0000-4000-8000-000000000002';
do $$ begin perform set_config('request.jwt.claim.sub','24000000-0000-4000-8000-000000000002',true); end $$;
set local role authenticated;
select is(public.reorder_my_group(current_setting('b09.reorder')::uuid,array[current_setting('b09.reorder_a')::uuid,current_setting('b09.reorder_b')::uuid])->>'error','forbidden','revoked child mutation denied');
reset role;
select * from finish();
rollback;
