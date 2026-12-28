const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('node:module').createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative,imports={}){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exports={};vm.runInNewContext(js.outputText,{exports,require:n=>{if(!(n in imports))throw Error(n);return imports[n];},Date,Set});
 return exports;
}
const core=load('packages/core/src/application/task-definition.ts');
const {createTaskRpcPort}=load('packages/infrastructure/src/task-definition-adapter.ts',{'@hackathon/core':core});
const familyId='00000000-0000-4000-8000-000000000001',childId='00000000-0000-4000-8000-000000000002',taskId='00000000-0000-4000-8000-000000000003';
const draft={title:'Preparar mochila',description:null,category:'school',iconKey:'book',durationMinutes:10,points:4,confirmationMode:'guardian',recurrence:'weekly',startsOn:'2028-02-29',endsOn:null,weekdays:[1,3],scheduledTime:'07:30',dayPeriod:null,childIds:[childId],steps:[{instruction:'Separar cadernos',durationMinutes:null}]};
test('task draft validates date, schedule, recurrence, visual and assigned children',()=>{
 expect(core.validTaskDraft(draft)).toBe(true);
 expect(core.validTaskDraft({...draft,title:'\t\n\u00a0\ufeff'})).toBe(false);
 expect(core.validTaskDraft({...draft,steps:[{instruction:'\n\t',durationMinutes:null}]})).toBe(false);
 expect(core.validTaskDraft({...draft,title:'🌟'.repeat(120)})).toBe(true);
 expect(core.validTaskDraft({...draft,title:'🌟'.repeat(121)})).toBe(false);
 for(const patch of [{startsOn:'2027-02-29'},{weekdays:[1,1]},{dayPeriod:'morning'},{iconKey:'invalid'},{points:-1},{childIds:[]},{scheduledTime:'25:00'},{confirmationMode:'invalid'}]){
   expect(core.validTaskDraft({...draft,...patch})).toBe(false);
 }
});
test('invalid draft never calls server; valid payload keeps snapshots inputs and decoding',async()=>{
 const call=jest.fn(async(name,args,decode)=>{const payload={...draft,id:taskId,familyId};return decode(payload)?{ok:true,data:payload}:{ok:false,error:'unavailable'};});
 const port=core.createTaskDefinitionUseCases(createTaskRpcPort(call));
 expect(await port.saveTaskDefinition({familyId,taskId:null,draft:{...draft,points:-1}})).toEqual({ok:false,error:'validation_error'});
 expect(call).not.toHaveBeenCalled();
 const result=await port.saveTaskDefinition({familyId,taskId:null,draft});
 expect(result.ok).toBe(true);
 expect(call.mock.calls[0][0]).toBe('save_task_definition');
 expect(call.mock.calls[0][1]).toEqual({p_family_id:familyId,p_task_id:null,p_input:draft});
 expect(core.validTaskDefinition({...draft,id:taskId,familyId,iconKey:'invalid'})).toBe(false);
});
