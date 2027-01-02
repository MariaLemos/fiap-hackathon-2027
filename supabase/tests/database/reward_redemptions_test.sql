-- B11 draft pgTAP; synthetic transaction fixture, no remote execution.
begin;
set local search_path=public,extensions;
select plan(62);
select ok(not has_table_privilege('authenticated','public.rewards','INSERT')
 and not has_table_privilege('authenticated','public.reward_redemptions','UPDATE')
 and not has_table_privilege('authenticated','public.reward_redemptions','SELECT')
 and not has_table_privilege('authenticated','public.points_history_entries','INSERT'),'RPC-only reward and ledger writes');
select ok(not has_function_privilege('anon','public.redeem_reward(uuid,uuid,uuid,uuid,text,text)','EXECUTE')
 and not has_function_privilege('anon','public.list_rewards(uuid,integer,timestamptz,uuid)','EXECUTE')
 and not has_function_privilege('authenticated','private.lock_reward_child(uuid,uuid)','EXECUTE'),'no anon or private mutation access');
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('28000000-0000-4000-8000-000000000001','b11-owner@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('28000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now()),
 ('28000000-0000-4000-8000-000000000003','b11-other@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('28000000-0000-4000-8000-000000000004',null,null,true,'authenticated','authenticated',now(),now());
do $$
declare fam uuid;kid uuid;sib uuid;day date;reply jsonb;v_name text;v_points int;occ uuid;
begin
 perform set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000001',true);
 perform public.create_family('B11 family','Guardian B11','America/Sao_Paulo');
 select id into fam from public.families where name='B11 family';
 perform set_config('b11.family',fam::text,true);
 perform set_config('b11.guardian',private.active_profile()::text,true);
 perform public.create_child(fam,'B11 child','star');perform public.create_child(fam,'B11 sibling');
 select id into kid from public.profiles where display_name='B11 child';
 select id into sib from public.profiles where display_name='B11 sibling';
 perform set_config('b11.child',kid::text,true);perform set_config('b11.sibling',sib::text,true);
 insert into private.profile_access(auth_user_id,profile_id,access_kind)
 values('28000000-0000-4000-8000-000000000002',kid,'child_device'),
 ('28000000-0000-4000-8000-000000000004',sib,'child_device');
 day:=(statement_timestamp() at time zone 'America/Sao_Paulo')::date;
 for v_name,v_points in values('first',10),('second',5) loop
  reply:=public.save_task_definition(fam,null,jsonb_build_object('title','B11 '||v_name,'description',null,'category','routine','iconKey','book',
    'durationMinutes',5,'points',v_points,'confirmationMode','guardian','recurrence','once','startsOn',day,'endsOn',null,'weekdays',null,
    'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(kid),'steps',jsonb_build_array(jsonb_build_object('instruction','Etapa A','durationMinutes',2))));
  if reply->>'ok' is distinct from 'true' then raise exception 'fixture task failed'; end if;
  select id into occ from public.task_occurrences where child_profile_id=kid and title='B11 '||v_name;
  if occ is null then raise exception 'fixture occurrence missing'; end if;
  perform set_config('b11.'||v_name,occ::text,true);
 end loop;
 perform set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000003',true);
 perform public.create_family('B11 other family','Guardian other','America/Sao_Paulo');
 perform set_config('b11.other',private.active_profile()::text,true);
 perform set_config('b11.other_family',(select id::text from public.families where name='B11 other family'),true);
 perform set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000001',true);
end $$;
set local role authenticated;
select is(public.complete_for_child(current_setting('b11.first')::uuid)->'data'->>'status','completed','existing B10 credit before reward');
select is(public.get_points_wallet(current_setting('b11.child')::uuid)->'data'->>'balance','10','initial wallet from real credit');
select is(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000020',null,E'\t\ufeff',null,null,'1')->>'error','validation_error','Unicode whitespace-only title rejects');
select is(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000020',null,'Invalid',null,null,'0')->>'error','validation_error','zero cost rejects');
select is(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000020',null,'Invalid',null,null,'9223372036854775808')->>'error','validation_error','overflow rejects');
select set_config('b11.offer',(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000021',null,' Passeio ',null,'star','6')->'data')::text,true);
select set_config('b11.reward',(current_setting('b11.offer')::jsonb->>'id'),true);
select is(current_setting('b11.offer')::jsonb->>'title','Passeio','title normalized');
select is(current_setting('b11.offer')::jsonb->>'version','1','initial version exact text');
select is(current_setting('b11.reward'),'28000000-0000-4000-8000-000000000021','client UUID is offer ID');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,null,'Passeio',null,'star','6')->'data'->>'id',current_setting('b11.reward'),'exact creation replay returns same ID');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,null,'Different',null,'star','6')->>'error','conflict','creation replay with changed payload conflicts');
select is(public.save_reward(current_setting('b11.family')::uuid,null,null,'Valid',null,'star','6')->>'error','validation_error','creation requires UUID');
select set_config('b11.expensive',(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000022',null,'Grande passeio',null,'star','100')->'data'->>'id'),true);
select is(jsonb_array_length(public.list_rewards(current_setting('b11.family')::uuid)->'data'->'rewards'),2,'guardian rewards catalog');
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000003',true);
select is(public.list_rewards(current_setting('b11.family')::uuid)->>'error','forbidden','other family cannot list');
select is(public.save_reward(current_setting('b11.other_family')::uuid,current_setting('b11.reward')::uuid,null,'Passeio',null,'star','6')->>'error','conflict','collision in another authorized family reveals no offer');
reset role;
insert into public.family_memberships(family_id,guardian_profile_id)
 values(current_setting('b11.family')::uuid,current_setting('b11.other')::uuid);
set local role authenticated;
select is(jsonb_array_length(public.list_rewards(current_setting('b11.family')::uuid)->'data'->'rewards'),2,'other authorized guardian can see catalog');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,null,'Passeio',null,'star','6')->>'error','conflict','different creator in same family cannot replay creation');
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000002',true);
select is(jsonb_array_length(public.list_rewards(current_setting('b11.family')::uuid)->'data'->'rewards'),2,'child reads family catalog');
select is(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000023',null,'Child edit',null,null,'1')->>'error','forbidden','child cannot create rewards');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.sibling')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','6')->>'error','forbidden','child cannot redeem for sibling');
select set_config('b11.redeemed',(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,
 current_setting('b11.reward')::uuid,'28000000-0000-4000-8000-000000000011','1','6')->'data')::text,true);
select set_config('b11.redemption',current_setting('b11.redeemed')::jsonb->'redemption'->>'id',true);
select is(current_setting('b11.redeemed')::jsonb->>'balance','4','one successful child debit');
select is(current_setting('b11.redeemed')::jsonb->'redemption'->>'actorName','B11 child','actual child snapshot');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','6')->'data'->'redemption'->>'id',current_setting('b11.redemption'),'same key returns same immutable redemption');
select is(public.get_points_wallet()->'data'->>'balance','4','duplicate key no second debit');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','7')->>'error','conflict','same key different payload rejects');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.expensive')::uuid,
 '28000000-0000-4000-8000-000000000012','1','100')->>'error','insufficient_points','insufficient distinct typed error');
select is(jsonb_array_length(public.list_reward_redemptions(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid)->'data'->'redemptions'),1,'insufficient does not create redemption');
select is(jsonb_array_length(public.get_points_history()->'data'->'entries'),1,'legacy B10 credit-only endpoint preserved');
select is(jsonb_array_length(public.get_points_movements()->'data'->'entries'),2,'new mixed ledger includes debit');
select is((select v->>'amount' from jsonb_array_elements(public.get_points_movements()->'data'->'entries') v where v->>'kind'='debit'),'-6','signed debit exact');
select is(public.fulfill_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.redemption')::uuid)->>'error','forbidden','child cannot fulfill');
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000001',true);
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','6')->>'error','conflict','other actor cannot reuse same key');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,'1','Repriced',null,'star','2')->'data'->>'version','2','edit increments version');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,null,'Passeio',null,'star','6')->>'error','conflict','creation replay after edit never creates new offer');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000013','1','6')->>'error','conflict','stale offer does not debit');
-- Simulate an historical invisible guardian name predating B10 normalization.
reset role;
alter table public.profiles disable trigger profiles_visible_display_name;
update public.profiles set display_name=U&'\0009\FEFF' where id=current_setting('b11.guardian')::uuid;
alter table public.profiles enable trigger profiles_visible_display_name;
set local role authenticated;
select set_config('b11.fulfilled',(public.fulfill_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.redemption')::uuid)->'data')::text,true);
select is(current_setting('b11.fulfilled')::jsonb->>'status','fulfilled','guardian fulfills');
select is(current_setting('b11.fulfilled')::jsonb->>'fulfilledById',current_setting('b11.guardian'),'real fulfilling guardian');
select is(current_setting('b11.fulfilled')::jsonb->>'fulfilledByName','Responsável sem nome','legacy invisible guardian name has safe display fallback');
select is(public.fulfill_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.redemption')::uuid)->'data'->>'fulfilledAt',current_setting('b11.fulfilled')::jsonb->>'fulfilledAt','repeat retains delivery timestamp');
select is(public.get_points_wallet(current_setting('b11.child')::uuid)->'data'->>'balance','4','fulfillment no second debit');
select is(public.archive_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,'2')->'data'->>'version','3','archive increments version');
select is(public.save_reward(current_setting('b11.family')::uuid,current_setting('b11.reward')::uuid,null,'Passeio',null,'star','6')->>'error','conflict','creation replay after archive never resurrects offer');
select is(jsonb_array_length(public.list_rewards(current_setting('b11.family')::uuid)->'data'->'rewards'),1,'archived omitted from catalog');
select is(public.complete_for_child(current_setting('b11.second')::uuid)->'data'->>'status','completed','existing B10 credit after debit');
select is(public.get_points_wallet(current_setting('b11.child')::uuid)->'data'->>'balance','9','second credit adds to signed wallet');
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000002',true);
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','6')->'data'->'redemption'->>'title','Passeio','replay after edit archive retains original snapshot');
select is(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.reward')::uuid,
 '28000000-0000-4000-8000-000000000011','1','6')->'data'->>'balance','9','replay reports current authoritative balance');
select is(public.list_reward_redemptions(current_setting('b11.family')::uuid,current_setting('b11.sibling')::uuid)->>'error','forbidden','sibling history denied');
reset role;
select is((select sum(amount)::text from public.points_history_entries where child_profile_id=current_setting('b11.child')::uuid),'9','ledger sum reconciles');
select is((select count(*)::integer from public.points_history_entries where reward_redemption_id=current_setting('b11.redemption')::uuid),1,'one immutable debit');
select throws_ok(format('update public.points_history_entries set amount=amount where reward_redemption_id=%L::uuid',current_setting('b11.redemption')),
 '23514','immutable reward debit invariant','even owner cannot rewrite a debit');
select throws_ok(format('delete from public.points_history_entries where reward_redemption_id=%L::uuid',current_setting('b11.redemption')),
 '23514','immutable reward debit invariant','even owner cannot delete a debit');
select throws_ok(format('delete from public.reward_redemptions where id=%L::uuid',current_setting('b11.redemption')),
 '23514','immutable redemption invariant','even owner cannot delete a redemption');
-- A legacy child display name is preserved as stored; new redemption snapshots use a safe label.
alter table public.profiles disable trigger profiles_visible_display_name;
update public.profiles set display_name=U&'\0009\FEFF' where id=current_setting('b11.child')::uuid;
alter table public.profiles enable trigger profiles_visible_display_name;
set local role authenticated;
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000001',true);
select set_config('b11.cheap',public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000024',null,'Leitura extra',null,'book','1')->'data'->>'id',true);
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000002',true);
select set_config('b11.legacy',(public.redeem_reward(current_setting('b11.family')::uuid,current_setting('b11.child')::uuid,current_setting('b11.cheap')::uuid,
 '28000000-0000-4000-8000-000000000014','1','1')->'data')::text,true);
select is(current_setting('b11.legacy')::jsonb->'redemption'->>'actorName','Criança sem nome','legacy invisible child name has safe fallback');
select is(current_setting('b11.legacy')::jsonb->'redemption'->>'actorId',current_setting('b11.child'),'legacy actor UUID unchanged');
select is(current_setting('b11.legacy')::jsonb->>'balance','8','legacy-name debit is replayable and visible');
reset role;
select is((select display_name from public.profiles where id=current_setting('b11.child')::uuid),U&'\0009\FEFF','raw historical display name preserved');
select is((select sum(amount)::text from public.points_history_entries where child_profile_id=current_setting('b11.child')::uuid),'8','second redemption ledger reconciles');
update private.profile_access set revoked_at=clock_timestamp() where auth_user_id='28000000-0000-4000-8000-000000000002';
set local role authenticated;
select is(public.list_rewards(current_setting('b11.family')::uuid)->>'error','forbidden','revoked child catalog fails closed');
select is(public.get_points_movements(current_setting('b11.child')::uuid)->>'error','forbidden','revoked child movement history fails closed');
select set_config('request.jwt.claim.sub','28000000-0000-4000-8000-000000000001',true);
select is(public.save_reward(current_setting('b11.family')::uuid,'28000000-0000-4000-8000-000000000025',null,'Leitura extra',null,'book','1')->'data'->>'id','28000000-0000-4000-8000-000000000025','distinct UUID permits intentional identical reward');
reset role;
select * from finish();
rollback;
