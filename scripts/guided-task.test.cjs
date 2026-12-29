const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('node:module').createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative,imports={}){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exports={};vm.runInNewContext(js.outputText,{exports,require:n=>{if(!(n in imports))throw Error(n);return imports[n];},Date,Set});return exports;
}
const task=load('packages/core/src/application/task-definition.ts'),routine=load('packages/core/src/application/routine-read.ts',{'./task-definition':task});
const core=load('packages/core/src/application/guided-task.ts',{'./task-definition':task,'./routine-read':routine});
const {createGuidedRpcPort}=load('packages/infrastructure/src/guided-task-adapter.ts',{'@hackathon/core':core});
const clock=load('packages/presentation/src/execution-timer.ts');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={profileId:id(1),familyId:id(2),occurrenceId:id(3),stepId:id(4)};
const dto={id:scope.occurrenceId,title:'Leitura guiada',description:null,category:'school',iconKey:'book',status:'in_progress',durationMinutes:15,steps:[{id:id(4),position:1,instruction:'Preparar',durationMinutes:2,done:true},{id:id(5),position:2,instruction:'Ler',durationMinutes:3,done:false}]};
test('strict guided snapshots, ordered prefix and no fabricated task status',()=>{
 expect(core.validGuidedTask(dto)).toBe(true);expect(core.currentGuidedStep(dto).id).toBe(id(5));
 for(const steps of [[...dto.steps].reverse(),[{...dto.steps[0],done:false},{...dto.steps[1],done:true}],[{...dto.steps[0],position:2}], [{...dto.steps[0],durationMinutes:0}], [{...dto.steps[0],done:'yes'}]]){
  expect(core.validGuidedTask({...dto,steps})).toBe(false);
 }
 expect(core.validGuidedTask({...dto,status:'finished'})).toBe(false);
});
test('adapter uses own occurrence RPCs, strict id/done response and input validation',async()=>{
 let response=dto;
 const call=jest.fn(async(name,args,decode)=>decode(response)?{ok:true,data:response}:{ok:false,error:'unavailable'});
 const port=core.createGuidedTaskUseCases(createGuidedRpcPort(call));
 expect(await port.startMyTask({occurrenceId:'invalid'})).toEqual({ok:false,error:'validation_error'});expect(call).not.toHaveBeenCalled();
 expect((await port.getMyTask({occurrenceId:dto.id})).ok).toBe(true);
 expect(call.mock.calls[0].slice(0,2)).toEqual(['get_my_task',{p_occurrence_id:dto.id}]);
 expect((await port.startMyTask({occurrenceId:dto.id})).ok).toBe(true);
 expect((await port.completeMyTaskStep({occurrenceId:dto.id,stepId:id(5)})).ok).toBe(false);
 response={...dto,steps:dto.steps.map(s=>({...s,done:true}))};
 expect((await port.completeMyTaskStep({occurrenceId:dto.id,stepId:id(5)})).ok).toBe(true);
 expect(call.mock.calls.at(-1).slice(0,2)).toEqual(['complete_my_task_step',{p_occurrence_id:dto.id,p_step_id:id(5)}]);
 response={...dto,id:id(999)};expect((await port.getMyTask({occurrenceId:dto.id})).ok).toBe(false);
});
test('absolute deadline handles suspended/reload time, pause, resume and zero without writes',()=>{
 const t=clock.startTimer(scope,2,1000);
 expect(clock.remainingTimerMs(t,31000)).toBe(90000);
 const paused=clock.pauseTimer(t,31000);expect(clock.remainingTimerMs(paused,999999)).toBe(90000);
 const resumed=clock.resumeTimer(paused,200000);expect(clock.remainingTimerMs(resumed,245000)).toBe(45000);
 expect(clock.remainingTimerMs(resumed,999999)).toBe(0);expect(clock.timerLabel(0)).toBe('00:00');
 expect(clock.resumeTimer(clock.pauseTimer(resumed,999999),1000000).remainingMs).toBe(0);
 expect(clock.validTimerMinutes('10')).toBe(true);for(const bad of ['','0','-1','1.2','NaN','2147483648'])expect(clock.validTimerMinutes(bad)).toBe(false);
});
test('serialized paged storage preserves separate clocks, rehydrates same device and clears only pertinent scope',async()=>{
 const values=new Map(),writes=jest.fn(async(k,v)=>{values.set(k,v);}),storage={getItem:async k=>values.get(k)??null,setItem:writes,removeItem:async k=>{values.delete(k);}};
 let store=clock.createTimerStore(storage,'timer');
 const first=clock.pauseTimer(clock.startTimer(scope,2,1000),31000),next={...scope,stepId:id(5)};
 await store.save(first);await store.save(clock.startTimer(next,3,1000));
 store=clock.createTimerStore(storage,'timer');
 expect(await store.read(scope)).toEqual(first);expect((await store.read(next)).deadlineMs).toBe(181000);
 const before=writes.mock.calls.length;for(let i=0;i<20;i++)clock.remainingTimerMs(first,50000+i);expect(writes).toHaveBeenCalledTimes(before);
 await store.clearStep(scope);expect(await store.read(scope)).toBeNull();expect(await store.read(next)).not.toBeNull();
 for(let i=0;i<18;i++)await store.save(clock.startTimer({...scope,occurrenceId:id(100+i),stepId:null},1,1000));
 expect([...values.values()].every(v=>v.length<2048)).toBe(true);
 await store.clearOccurrence(scope);expect(await store.read(next)).toBeNull();
 expect(await store.read({...scope,profileId:id(99)})).toBeNull();expect(values.size).toBe(0);
 await store.save(clock.startTimer(scope,1,1000));await store.clear();expect(await store.read(scope)).toBeNull();expect(values.size).toBe(0);
});

test('mixed-case UUID inputs canonicalize at use case and adapter; canonical result remains bound to the same occurrence and step',async()=>{
 const occurrenceId='abcdefab-1234-4abc-8def-abcdefabcdef',stepId='abcdefcd-4321-4abc-8def-abcdefabcdee';
 const mixedOccurrence='ABCDEFab-1234-4AbC-8dEF-ABCDEFabcdef',mixedStep='ABCDEFcd-4321-4AbC-8dEF-ABCDEFabcdee';
 let response={...dto,id:occurrenceId,steps:[{...dto.steps[0],id:stepId,done:true}]};
 const call=jest.fn(async(name,args,decode)=>decode(response)?{ok:true,data:response}:{ok:false,error:'unavailable'});
 const adapter=createGuidedRpcPort(call),port=core.createGuidedTaskUseCases(adapter);
 for(const entry of [port,adapter]){
  expect((await entry.getMyTask({occurrenceId:mixedOccurrence})).ok).toBe(true);
  expect(call.mock.calls.at(-1).slice(0,2)).toEqual(['get_my_task',{p_occurrence_id:occurrenceId}]);
  expect((await entry.startMyTask({occurrenceId:mixedOccurrence})).ok).toBe(true);
  expect(call.mock.calls.at(-1).slice(0,2)).toEqual(['start_my_task',{p_occurrence_id:occurrenceId}]);
  expect((await entry.completeMyTaskStep({occurrenceId:mixedOccurrence,stepId:mixedStep})).ok).toBe(true);
  expect(call.mock.calls.at(-1).slice(0,2)).toEqual(['complete_my_task_step',{p_occurrence_id:occurrenceId,p_step_id:stepId}]);
  const before=call.mock.calls.length;
  expect(await entry.getMyTask({occurrenceId:' '+mixedOccurrence})).toEqual({ok:false,error:'validation_error'});
  expect(await entry.getMyTask({occurrenceId:mixedOccurrence+'\n'})).toEqual({ok:false,error:'validation_error'});
  expect(await entry.completeMyTaskStep({occurrenceId:mixedOccurrence,stepId:'not-a-uuid'})).toEqual({ok:false,error:'validation_error'});
  expect(call.mock.calls).toHaveLength(before);
 }
 response={...response,id:dto.id};expect((await port.getMyTask({occurrenceId:mixedOccurrence})).ok).toBe(false);
 expect(core.validGuidedTask({...dto,steps:[{...dto.steps[0],id:stepId},{...dto.steps[1],id:mixedStep}]})).toBe(false);
});
