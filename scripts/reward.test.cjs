const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createRequire}=require('node:module');
const ts=createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative,imports={}){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exported={};
 vm.runInNewContext(compiled.outputText,{exports:exported,require:n=>{if(!(n in imports))throw Error('Unexpected import '+n);return imports[n];}});
 return exported;
}
const task=load('packages/core/src/application/task-definition.ts');
const routine=load('packages/core/src/application/routine-read.ts',{'./task-definition':task});
const guided=load('packages/core/src/application/guided-task.ts',{'./task-definition':task,'./routine-read':routine});
const reward=load('packages/core/src/application/reward.ts',{'./guided-task':guided,'./task-definition':task});
const {createRewardRpcPort}=load('packages/infrastructure/src/reward-adapter.ts',{'@hackathon/core':{...guided,...task,...reward}});
const family='aaaaaaaa-0000-4000-8000-000000000001',child='bbbbbbbb-0000-4000-8000-000000000002',
 rewardId='cccccccc-0000-4000-8000-000000000003',key='dddddddd-0000-4000-8000-000000000004',
 redemptionId='eeeeeeee-0000-4000-8000-000000000005',actor='ffffffff-0000-4000-8000-000000000006';
const now='2026-12-31T23:30:00.123456-03:00';
const offer={id:rewardId,familyId:family,title:'Passeio',description:null,iconKey:'star',cost:'9007199254740993',version:'1',createdAt:now,archivedAt:null};
const redemption={id:redemptionId,rewardId,familyId:family,childId:child,operationKey:key,offerVersion:'1',title:offer.title,cost:offer.cost,
 actorId:actor,actorName:'Responsável',redeemedAt:now,status:'redeemed',fulfilledAt:null,fulfilledById:null,fulfilledByName:null};
const unavailable={ok:false,error:'unavailable'};
function fixture(response){
 const call=jest.fn(async(_name,_args,valid)=>valid(response)?{ok:true,data:response}:unavailable);
 return {call,port:createRewardRpcPort(call)};
}
test('reward catalog validates exact scope, bounded rows and canonical bigint strings',async()=>{
 const data={familyId:family,rewards:[offer]};
 const {call,port}=fixture(data);
 expect(await port.listRewards({familyId:family.toUpperCase(),limit:1,before:{createdAt:now,id:rewardId.toUpperCase()}})).toEqual({ok:true,data});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['list_rewards',{p_family_id:family,p_limit:1,p_before_created_at:now,p_before_id:rewardId}]);
 for(const invalid of [{...data,familyId:child},{...data,rewards:[{...offer,familyId:child}]},{...data,rewards:[offer,offer]},
  {...data,rewards:[{...offer,archivedAt:now}]},...['0','-1','01','9223372036854775808','1.0',2].map(cost=>({...data,rewards:[{...offer,cost}]})),
  {...data,rewards:[{...offer,createdAt:'2026-02-30T12:00:00Z'}]}])
  expect(await fixture(invalid).port.listRewards({familyId:family,limit:1})).toEqual(unavailable);
});
test('save and archive bind family, version and normalized fields without coercing costs',async()=>{
 const {call,port}=fixture(offer);
 expect(await port.saveReward({familyId:family,rewardId,title:' Passeio ',iconKey:'star',cost:offer.cost})).toEqual({ok:true,data:offer});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['save_reward',{p_family_id:family,p_reward_id:rewardId,p_expected_version:null,p_title:'Passeio',p_description:null,p_icon_key:'star',p_cost:offer.cost}]);
 const failed={ok:false,error:'validation_error'};
 expect(await port.saveReward({familyId:family,title:'Passeio',cost:offer.cost})).toEqual(failed);
 expect(await port.saveReward({familyId:family,expectedVersion:'1',title:'Passeio',cost:offer.cost})).toEqual(failed);
 expect(call.mock.calls).toHaveLength(1);
 expect(await fixture({...offer,id:child}).port.saveReward({familyId:family,rewardId,title:'Passeio',iconKey:'star',cost:offer.cost})).toEqual(unavailable);
 expect(await fixture({...offer,version:'2'}).port.saveReward({familyId:family,rewardId,expectedVersion:'1',title:'Passeio',iconKey:'star',cost:offer.cost})).toMatchObject({ok:true});
 expect(await fixture({...offer,version:'2',archivedAt:now}).port.archiveReward({familyId:family,rewardId,expectedVersion:'1'})).toMatchObject({ok:true});
 expect(await fixture({...offer,version:'1',archivedAt:now}).port.archiveReward({familyId:family,rewardId,expectedVersion:'1'})).toEqual(unavailable);
});
test('redemption response binds exact intent; unknown transport does not generate another key',async()=>{
 const input={familyId:family.toUpperCase(),childId:child,rewardId,operationKey:key,expectedVersion:'1',expectedCost:offer.cost};
 const data={redemption,balance:'0'};
 const {call,port}=fixture(data);
 expect(await port.redeemReward(input)).toEqual({ok:true,data});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['redeem_reward',{p_family_id:family,p_child_id:child,p_reward_id:rewardId,p_operation_key:key,p_expected_version:'1',p_expected_cost:offer.cost}]);
 for(const r of [{...redemption,operationKey:actor},{...redemption,childId:actor},{...redemption,familyId:child},
  {...redemption,rewardId:actor},{...redemption,cost:'5'},{...redemption,offerVersion:'2'}])
  expect(await fixture({redemption:r,balance:'0'}).port.redeemReward(input)).toEqual(unavailable);
 expect(await port.redeemReward({...input,operationKey:'not-uuid'})).toEqual({ok:false,error:'validation_error'});
 expect(call.mock.calls).toHaveLength(1);
 const transport=jest.fn(async()=>unavailable);const pending=createRewardRpcPort(transport);
 expect(await pending.redeemReward(input)).toEqual(unavailable);
 expect(transport).toHaveBeenCalledTimes(1);
 expect(await pending.redeemReward(input)).toEqual(unavailable);
 expect(transport.mock.calls[1][1].p_operation_key).toEqual(key);
 const insufficient=createRewardRpcPort(async()=>({ok:false,error:'insufficient_points'}));
 expect(await insufficient.redeemReward(input)).toEqual({ok:false,error:'insufficient_points'});
});
test('redemption history validates family, child, uniqueness and state; fulfillment is scoped',async()=>{
 const data={familyId:family,childId:child,redemptions:[redemption]};
 const {call,port}=fixture(data);
 expect(await port.listRewardRedemptions({familyId:family,childId:child,limit:1,before:{redeemedAt:now,id:redemptionId}})).toEqual({ok:true,data});
 expect(call.mock.calls[0][1]).toEqual({p_family_id:family,p_child_id:child,p_limit:1,p_before_redeemed_at:now,p_before_id:redemptionId});
 for(const bad of [{...data,childId:actor},{...data,familyId:child},
  {...data,redemptions:[redemption,{...redemption,id:actor}]},{...data,redemptions:[{...redemption,fulfilledAt:now}]}])
  expect(await fixture(bad).port.listRewardRedemptions({familyId:family,childId:child})).toEqual(unavailable);
 const fulfilled={...redemption,status:'fulfilled',fulfilledAt:now,fulfilledById:actor,fulfilledByName:'Responsável'};
 expect(await fixture(fulfilled).port.fulfillReward({familyId:family,childId:child,redemptionId})).toMatchObject({ok:true});
 expect(await fixture(redemption).port.fulfillReward({familyId:family,childId:child,redemptionId})).toEqual(unavailable);
});

const {createRewardIntentMemory,matchesRedeemOutcome}=load('packages/presentation/src/rewards/redeem-intent.ts',{'@hackathon/core':{...guided,...reward}});
test('pending intent survives remount, blocks conflicting offer and stale owner callbacks',()=>{
 const memory=createRewardIntentMemory(),{port}=fixture({redemption,balance:'0'});
 const scope={port,epoch:1,profileId:child,familyId:family,childId:child,role:'child'};
 expect(memory.activate(scope)).toBe(true);
 const generate=jest.fn(()=>key);
 const initial=memory.begin(scope,offer,generate);
 expect(initial).toMatchObject({ok:true,intent:{input:{operationKey:key,expectedCost:offer.cost},phase:'ready'}});
 expect(memory.begin(scope,offer,generate)).toMatchObject(initial);
 expect(generate).toHaveBeenCalledTimes(1);
 expect(memory.begin(scope,{...offer,version:'2'},generate)).toEqual({ok:false,reason:'unresolved'});
 expect(memory.take(scope,key)).toMatchObject({operationKey:key});
 expect(memory.take(scope,key)).toBeUndefined();
 expect(memory.markUnknown(scope,key)).toBe(true);
 expect(memory.get(scope)).toMatchObject({input:{operationKey:key},phase:'unknown'});
 expect(memory.take(scope,key)).toMatchObject({operationKey:key});
 expect(memory.settle(scope,key)).toBe(true);
 expect(memory.get(scope)).toBeUndefined();
 const next={...scope,epoch:2};
 expect(memory.activate(next)).toBe(true);
 expect(memory.begin(next,offer,()=>actor)).toMatchObject({ok:true});
 expect(memory.activate(scope)).toBe(false);
 expect(memory.markUnknown(scope,key)).toBe(false);
 expect(memory.settle(scope,key)).toBe(false);
 expect(memory.get(next)).toMatchObject({input:{operationKey:actor}});
 memory.retireIdentity();
 expect(memory.get(next)).toBeUndefined();
});

test('a matching key is insufficient without the real scoped actor in the response',()=>{
 const {port}=fixture({redemption,balance:'0'});
 const scope={port,epoch:1,profileId:actor,familyId:family,childId:child,role:'guardian'};
 const input={familyId:family,childId:child,rewardId,operationKey:key,expectedVersion:'1',expectedCost:offer.cost};
 expect(matchesRedeemOutcome(scope,input,{redemption,balance:'0'})).toBe(true);
 expect(matchesRedeemOutcome(scope,input,{redemption:{...redemption,actorId:child},balance:'0'})).toBe(false);
});

const {createRewardCreateMemory,matchesRewardCreation}=load('packages/presentation/src/rewards/reward-create-intent.ts',{'@hackathon/core':{...guided,...reward}});
test('creation survives remount and refuses another UUID until exact result or definitive conflict',()=>{
 const {port}=fixture(offer),scope={port,epoch:1,profileId:actor,familyId:family,role:'guardian'};
 const memory=createRewardCreateMemory(),generate=jest.fn(()=>rewardId);
 const draft={title:' Passeio ',description:null,iconKey:'star',cost:offer.cost};
 expect(memory.activate(scope)).toBe(true);
 const intent=memory.begin(scope,draft,generate);
 expect(intent.input.rewardId).toBe(rewardId);
 expect(memory.take(scope,rewardId)).toMatchObject({title:'Passeio',rewardId});
 expect(memory.take(scope,rewardId)).toBeUndefined();
 expect(memory.markUnknown(scope,rewardId)).toBe(true);
 expect(memory.activate(scope)).toBe(true);
 expect(memory.begin(scope,{...draft,title:'Outra'},generate).input).toEqual(intent.input);
 expect(generate).toHaveBeenCalledTimes(1);
 expect(memory.take(scope,rewardId)).toEqual(intent.input);
 expect(matchesRewardCreation(intent.input,offer)).toBe(true);
 expect(matchesRewardCreation(intent.input,{...offer,id:child})).toBe(false);
 expect(matchesRewardCreation(intent.input,{...offer,version:'2'})).toBe(false);
 expect(memory.settle(scope,rewardId)).toBe(true);
 expect(memory.get(scope)).toBeUndefined();
 const other={...scope,familyId:child};
 expect(memory.begin(scope,draft,()=>key).input.rewardId).toBe(key);
 expect(memory.activate(other)).toBe(true);
 expect(memory.get(scope).input.rewardId).toBe(key);
 memory.reconcile({port,epoch:1,profileId:actor,familyIds:[child]});
 expect(memory.get(scope)).toBeUndefined();
 expect(memory.settle(scope,key)).toBe(false);
 memory.retireIdentity(2);
 expect(memory.activate(scope)).toBe(false);
});

test('background conceals uncertain redemption and permits only deliberate same-key retry in verified scope',()=>{
 const memory=createRewardIntentMemory(),{port}=fixture({redemption,balance:'0'});
 const scope={port,epoch:1,profileId:child,familyId:family,childId:child,role:'child'};
 const generate=jest.fn(()=>key);
 memory.activate(scope);memory.begin(scope,offer,generate);memory.take(scope,key);
 memory.suspendIdentity(2);
 expect(memory.get(scope)).toBeUndefined();
 expect(memory.activate(scope)).toBe(false);
 expect(memory.settle(scope,key)).toBe(false);
 expect(memory.markUnknown(scope,key)).toBe(false);
 const same={...scope,epoch:2};
 expect(memory.activate(same)).toBe(false);
 expect(memory.get(same)).toBeUndefined();
 expect(memory.take(same,key)).toBeUndefined();
 memory.reconcile({port,epoch:2,profileId:child,role:'child',scopes:[{familyId:family,childIds:[child]}]});
 expect(memory.activate(same)).toBe(true);
 expect(memory.get(same)).toMatchObject({input:{operationKey:key},phase:'unknown'});
 expect(memory.take(same,key)).toMatchObject({operationKey:key});
 expect(generate).toHaveBeenCalledTimes(1);
 memory.suspendIdentity(3);
 const other={...same,epoch:3,profileId:actor,childId:actor};
 memory.reconcile({port,epoch:3,profileId:actor,role:'child',scopes:[{familyId:family,childIds:[actor]}]});
 expect(memory.activate(other)).toBe(true);
 expect(memory.get(other)).toBeUndefined();
 expect(memory.settle(same,key)).toBe(false);
});

test('background preserves uncertain creation only for the verified same guardian and allowed family',()=>{
 const memory=createRewardCreateMemory(),{port}=fixture(offer);
 const scope={port,epoch:1,profileId:actor,familyId:family,role:'guardian'};
 const generate=jest.fn(()=>rewardId);
 const draft={title:'Passeio',description:null,iconKey:'star',cost:offer.cost};
 memory.activate(scope);memory.begin(scope,draft,generate);memory.take(scope,rewardId);
 memory.suspendIdentity(2);
 const same={...scope,epoch:2};
 expect(memory.get(scope)).toBeUndefined();
 expect(memory.activate(scope)).toBe(false);
 expect(memory.settle(scope,rewardId)).toBe(false);
 expect(memory.markUnknown(scope,rewardId)).toBe(false);
 expect(memory.activate(same)).toBe(false);
 expect(memory.get(same)).toBeUndefined();
 expect(memory.take(same,rewardId)).toBeUndefined();
 memory.reconcile({port,epoch:2,profileId:actor,familyIds:[family]});
 expect(memory.activate(same)).toBe(true);
 expect(memory.get(same)).toMatchObject({input:{rewardId},phase:'unknown'});
 expect(memory.take(same,rewardId)).toMatchObject({rewardId});
 expect(generate).toHaveBeenCalledTimes(1);
 memory.suspendIdentity(3);
 const denied={...same,epoch:3};
 memory.reconcile({port,epoch:3,profileId:actor,familyIds:[]});
 expect(memory.activate(denied)).toBe(true);
 expect(memory.get(denied)).toBeUndefined();
 expect(memory.settle(same,rewardId)).toBe(false);
});
