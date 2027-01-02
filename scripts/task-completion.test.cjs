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
const completion=load('packages/core/src/application/task-completion.ts',{'./guided-task':guided});
const {createTaskCompletionRpcPort}=load('packages/infrastructure/src/task-completion-adapter.ts',{'@hackathon/core':{...guided,...completion}});
const own='aaaaaaaa-0000-4000-8000-000000000001';
const other='bbbbbbbb-0000-4000-8000-000000000002';
const step='cccccccc-0000-4000-8000-000000000003';
const entry='dddddddd-0000-4000-8000-000000000004';
const now='2026-12-29T12:00:00+00:00';
const snapshot=(id=own,status='completed',done=true)=>({id,title:'Leitura',description:null,category:'routine',iconKey:'book',status,durationMinutes:3,steps:[{id:step,instruction:'Ler',position:1,durationMinutes:3,done}]});
const failed={ok:false,error:'unavailable'};
function fixture(response){
 const call=jest.fn(async(_name,_args,valid)=>valid(response)?{ok:true,data:response}:failed);
 return {call,port:createTaskCompletionRpcPort(call)};
}
test('submit binds canonical occurrence identity and accepts only final submission states',async()=>{
 for(const status of ['awaiting_approval','completed']){
  const data=snapshot(own,status);const {call,port}=fixture(data);
  expect(await port.submitMyTask({occurrenceId:own.toUpperCase()})).toEqual({ok:true,data});
  expect(call.mock.calls[0].slice(0,2)).toEqual(['submit_my_task',{p_occurrence_id:own}]);
 }
 for(const data of [snapshot(other),snapshot(own,'pending'),snapshot(own,'in_progress'),snapshot(own,'returned'),snapshot(own,'cancelled'),snapshot(own,'completed',false)]){
  expect(await fixture(data).port.submitMyTask({occurrenceId:own})).toEqual(failed);
 }
});
test('guardian mutations reject wrong occurrence, uncompleted state or incomplete steps',async()=>{
 for(const method of ['approveTask','completeForChild']){
  const data=snapshot(own,'completed');
  expect(await fixture(data).port[method]({occurrenceId:own})).toEqual({ok:true,data});
  for(const wrong of [snapshot(other),snapshot(own,'awaiting_approval'),snapshot(own,'completed',false)]){
   expect(await fixture(wrong).port[method]({occurrenceId:own})).toEqual(failed);
  }
 }
});
test('wallet and history bind requested child and history limit, preserve exact bigint strings',async()=>{
 const wallet={childId:own,balance:'9223372036854775807'};
 const {call,port}=fixture(wallet);
 expect(await port.getPointsWallet({childId:own.toUpperCase()})).toEqual({ok:true,data:wallet});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['get_points_wallet',{p_child_id:own}]);
 expect(await fixture({...wallet,childId:other}).port.getPointsWallet({childId:own})).toEqual(failed);
 expect(await fixture(wallet).port.getPointsWallet({})).toEqual({ok:true,data:wallet});
 expect(await fixture({...wallet,balance:'9223372036854775808'}).port.getPointsWallet({childId:own})).toEqual(failed);
 const item={id:entry,amount:'7',occurrenceId:own,actorId:other,createdAt:now,title:'Leitura'};
 const data={childId:own,entries:[item]};
 expect(await fixture(data).port.getPointsHistory({childId:own.toUpperCase(),limit:1})).toEqual({ok:true,data});
 expect(await fixture({...data,childId:other}).port.getPointsHistory({childId:own,limit:1})).toEqual(failed);
 expect(await fixture({...data,entries:[item,{...item,id:step}]}).port.getPointsHistory({childId:own,limit:1})).toEqual(failed);
 const invalid=fixture(data);
 expect(await invalid.port.getPointsHistory({childId:'not-uuid'})).toEqual({ok:false,error:'validation_error'});
 expect(invalid.call).not.toHaveBeenCalled();
});

test('confirmation provenance is scoped to completed status, bounded ISO timestamp and actual named actor',()=>{
 const confirmation={actorName:'Responsável dois',actorKind:'guardian',confirmedAt:'2026-12-29T12:00:00.123456+00:00',timezone:'America/Sao_Paulo'};
 const occurrence={id:own,scheduledDate:'2026-12-29',scheduledTime:null,dayPeriod:'morning',title:'Leitura',category:'routine',iconKey:'book',status:'completed'};
 expect(guided.validGuidedTask({...snapshot(),confirmation})).toBe(true);
 expect(routine.validOccurrenceSummary({...occurrence,confirmation})).toBe(true);
 for(const legacy of [undefined,null]){
  expect(guided.validGuidedTask({...snapshot(),confirmation:legacy})).toBe(true);
  expect(routine.validOccurrenceSummary({...occurrence,confirmation:legacy})).toBe(true);
 }
 for(const bad of [{...confirmation,actorName:''},{...confirmation,actorName:'a'.repeat(101)},{...confirmation,actorKind:'unknown'},
  {...confirmation,confirmedAt:'2026-02-30T12:00:00Z'},{...confirmation,confirmedAt:'2026-12-29T25:00:00Z'},
  {...confirmation,confirmedAt:'2026-12-29T12:00:00.1234567Z'},{...confirmation,timezone:'bad zone'}]){
  expect(guided.validGuidedTask({...snapshot(),confirmation:bad})).toBe(false);
  expect(routine.validOccurrenceSummary({...occurrence,confirmation:bad})).toBe(false);
 }
 expect(guided.validGuidedTask({...snapshot(own,'awaiting_approval'),confirmation})).toBe(false);
 expect(routine.validOccurrenceSummary({...occurrence,status:'pending',confirmation})).toBe(false);
});

test('guarded mutations bind current attempt and refuse invalid or mismatching identity',async()=>{
 const attemptId='eeeeeeee-0000-4000-8000-000000000005',data={...snapshot(),attemptId,attemptNumber:1};
 const {call,port}=fixture(data);
 expect(await port.approveTask({occurrenceId:own.toUpperCase(),attemptId:attemptId.toUpperCase()})).toEqual({ok:true,data});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['approve_task_attempt',{p_occurrence_id:own,p_attempt_id:attemptId}]);
 expect(await port.approveTask({occurrenceId:own,attemptId:'invalid'})).toEqual({ok:false,error:'validation_error'});
 expect(call.mock.calls).toHaveLength(1);
 expect(await fixture({...data,attemptId:other}).port.approveTask({occurrenceId:own,attemptId})).toEqual(failed);
});
test('returned attempt and explicit resume validate identity, feedback, status and step preservation shape',async()=>{
 const attemptId='eeeeeeee-0000-4000-8000-000000000005',next='ffffffff-0000-4000-8000-000000000006';
 const latestReturn={feedback:'Revise com calma',actorName:'Guardião B10',returnedAt:now};
 const returned={...snapshot(own,'returned'),attemptId,attemptNumber:1,latestReturn};
 const {port,call}=fixture(returned);
 expect(await port.returnTask({occurrenceId:own,attemptId,feedback:' Revise com calma '})).toEqual({ok:true,data:returned});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['return_task_attempt',{p_occurrence_id:own,p_attempt_id:attemptId,p_feedback:latestReturn.feedback}]);
 expect(await port.returnTask({occurrenceId:own,attemptId,feedback:' '.repeat(10)})).toEqual({ok:false,error:'validation_error'});
 expect(await port.returnTask({occurrenceId:own,attemptId,feedback:'x'.repeat(501)})).toEqual({ok:false,error:'validation_error'});
 const resumed={...returned,status:'in_progress',attemptId:next,attemptNumber:2};
 expect(await fixture(resumed).port.resumeMyTask({occurrenceId:own,attemptId})).toEqual({ok:true,data:resumed});
 expect(await fixture({...resumed,attemptId}).port.resumeMyTask({occurrenceId:own,attemptId})).toEqual(failed);
 for(const bad of [{...returned,attemptId:undefined},{...returned,attemptNumber:0},{...returned,latestReturn:undefined},{...returned,latestReturn:{...latestReturn,returnedAt:'2026-02-30T12:00:00Z'}}])
  expect(guided.validGuidedTask(bad)).toBe(false);
});

test('mixed signed points ledger keeps legacy credit and requires one explicit debit origin',async()=>{
 const credit={id:entry,amount:'7',occurrenceId:own,actorId:other,createdAt:now,title:'Leitura'};
 const debit={id:step,kind:'debit',amount:'-9007199254740993',redemptionId:other,actorId:other,createdAt:now,title:'Passeio'};
 const data={childId:own,entries:[credit,debit]};
 expect(await fixture(data).port.getPointsHistory({childId:own})).toEqual({ok:true,data});
 for(const wrong of [{...debit,kind:'credit'},{...debit,kind:undefined},{...debit,amount:'7'},
   {...debit,amount:'-0'},{...debit,amount:'-9223372036854775808'},{...debit,occurrenceId:own},{...credit,redemptionId:other}])
  expect(await fixture({childId:own,entries:[wrong]}).port.getPointsHistory({childId:own})).toEqual(failed);
});
