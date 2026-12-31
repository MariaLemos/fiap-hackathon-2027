const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('node:module').createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative,imports={}){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exports={};vm.runInNewContext(js.outputText,{exports,require:n=>{if(!(n in imports))throw Error(n);return imports[n];},Date,Set});
 return exports;
}
const task=load('packages/core/src/application/task-definition.ts');
const core=load('packages/core/src/application/task-group.ts',{'./task-definition':task});
const {createTaskGroupRpcPort}=load('packages/infrastructure/src/task-group-adapter.ts',{'@hackathon/core':core});
const id=n=>'aaaaaaaa-0000-4000-8000-'+String(n).padStart(12,'0');
const family=id(1),otherFamily=id(2),child=id(3),group=id(4),taskIds=[id(5),id(6),id(7)],itemIds=[id(8),id(9),id(10)];
const draft={title:'Escolher atividade',mode:'choose_one',recurrence:'weekly',startsOn:'2028-02-29',endsOn:null,weekdays:[1,3],scheduledTime:null,dayPeriod:'morning',childIds:[child],itemTaskIds:taskIds};
const templateDraft={title:'Leitura',description:null,category:'school',iconKey:'book',durationMinutes:10,points:2,confirmationMode:'guardian',steps:[{instruction:'Ler',durationMinutes:null}]};
const definition={...draft,id:group,familyId:family};
const template={...templateDraft,id:taskIds[0],groupOnly:true};
const items=itemIds.map((itemId,index)=>({id:itemId,taskId:taskIds[index],title:'Atividade '+index,category:'school',iconKey:'book',durationMinutes:null,position:index+1,occurrenceId:null,status:null}));
const choice={id:group,title:'Escolha',mode:'choose_one',scheduledDate:'2028-02-29',scheduledTime:null,dayPeriod:'morning',selectedItemId:itemIds[0],items:items.map((v,i)=>i===0?{...v,occurrenceId:id(20),status:'pending'}:v)};
const reorder={...choice,mode:'reorder',selectedItemId:null,items:[
 {...items[2],position:1,occurrenceId:id(22),status:'pending'},
 {...items[0],position:1,occurrenceId:id(20),status:'cancelled'},
 {...items[1],position:3,occurrenceId:id(21),status:'pending'}
]};
const failed={ok:false,error:'unavailable'};
function fixture(response){
 const call=jest.fn(async(_name,_args,valid)=>valid(response)?{ok:true,data:response}:failed);
 return {call,port:core.createTaskGroupUseCases(createTaskGroupRpcPort(call))};
}
test('group draft rejects malformed dates/schedules and logical duplicate UUIDs before RPC',async()=>{
 expect(core.validTaskGroupDraft(draft)).toBe(true);
 const {call,port}=fixture(definition);
 for(const invalid of [{itemTaskIds:taskIds.slice(0,2)},{itemTaskIds:[taskIds[0],taskIds[0].toUpperCase(),taskIds[2]]},
  {childIds:[child,child.toUpperCase()]},{startsOn:'2027-02-29'},{weekdays:[1,1]},{scheduledTime:'25:00'},{dayPeriod:null},{endsOn:'2028-01-01'}]){
  expect(await port.saveTaskGroup({familyId:family,groupId:null,draft:{...draft,...invalid}})).toEqual({ok:false,error:'validation_error'});
 }
 expect(await port.reorderMyGroup({groupOccurrenceId:group,orderedItemIds:[itemIds[0],itemIds[0].toUpperCase()]})).toEqual({ok:false,error:'validation_error'});
 expect(call).not.toHaveBeenCalled();
 expect(await port.saveTaskGroup({familyId:family,groupId:null,draft})).toEqual({ok:true,data:definition});
 expect(call.mock.calls[0].slice(0,2)).toEqual(['save_task_group',{p_family_id:family,p_group_id:null,p_input:draft}]);
});
test('template draft rejects malformed steps and permits group-only legacy payload',()=>{
 expect(core.validTaskGroupTemplate(template)).toBe(true);
 for(const invalid of [{points:-1},{durationMinutes:0},{steps:[{instruction:'  ',durationMinutes:null}]},{steps:Array(51).fill(templateDraft.steps[0])},{groupOnly:'true'}])
  expect(core.validTaskGroupTemplate({...template,...invalid})).toBe(false);
});
test('definition/list and template mutations reject mismatched scoped identity and duplicate returns',async()=>{
 for(const o of [{...definition,familyId:otherFamily},{...definition,id:id(99)}])
  expect(await fixture(o).port.saveTaskGroup({familyId:family,groupId:group,draft})).toEqual(failed);
 expect(await fixture(definition).port.saveTaskGroup({familyId:family.toUpperCase(),groupId:group.toUpperCase(),draft})).toEqual({ok:true,data:definition});
 for(const o of [[definition,{...definition,familyId:otherFamily}],[definition,{...definition,id:group.toUpperCase()}]])
  expect(await fixture(o).port.listTaskGroups({familyId:family})).toEqual(failed);
 expect(await fixture([definition]).port.listTaskGroups({familyId:family})).toEqual({ok:true,data:[definition]});
 expect(await fixture({...template,id:id(99)}).port.saveGroupTaskTemplate({familyId:family,taskId:template.id,draft:templateDraft})).toEqual(failed);
 expect(await fixture([template,{...template,id:template.id.toUpperCase()}]).port.listGroupTaskTemplates({familyId:family})).toEqual(failed);
 expect(await fixture(template).port.saveGroupTaskTemplate({familyId:family,taskId:template.id.toUpperCase(),draft:templateDraft})).toEqual({ok:true,data:template});
 expect(await fixture({allowOverlap:true}).port.setMyTaskOverlapPreference({allowOverlap:false})).toEqual(failed);
});
test('choice decoder accepts historical cancellation but rejects unselected active obligation and duplicate identities',()=>{
 expect(core.validGroupChoice(choice)).toBe(true);
 const historical={...choice,items:choice.items.map((v,i)=>i===1?{...v,occurrenceId:id(21),status:'cancelled'}:v)};
 expect(core.validGroupChoice(historical)).toBe(true);
 expect(core.validGroupChoice({...choice,selectedItemId:itemIds[0].toUpperCase()})).toBe(true);
 for(const invalid of [
  {...historical,items:historical.items.map((v,i)=>i===1?{...v,status:'pending'}:v)},
  {...choice,items:choice.items.map((v,i)=>i===1?{...v,id:itemIds[0].toUpperCase()}:v)},
  {...choice,items:choice.items.map((v,i)=>i===1?{...v,taskId:taskIds[0].toUpperCase()}:v)},
  {...historical,items:historical.items.map((v,i)=>i===1?{...v,occurrenceId:id(20).toUpperCase()}:v)},
  {...choice,selectedItemId:id(99)},{...choice,items:choice.items.slice(0,2)}])
  expect(core.validGroupChoice(invalid)).toBe(false);
 expect(core.validMyChoices({localDate:'2028-02-29',timezone:'UTC',groups:[choice,{...choice,id:group.toUpperCase()}]})).toBe(false);
});
test('reorder decoder permits gaps and historical collisions, not duplicated active positions or missing occurrence',()=>{
 expect(core.validGroupChoice(reorder)).toBe(true);
 for(const invalid of [
  {...reorder,items:reorder.items.map((v,i)=>i===2?{...v,position:1}:v)},
  {...reorder,items:reorder.items.map((v,i)=>i===2?{...v,occurrenceId:null,status:null}:v)},
  {...reorder,items:reorder.items.slice().reverse()},
  {...reorder,selectedItemId:itemIds[0]}])
  expect(core.validGroupChoice(invalid)).toBe(false);
});
test('choice and reorder adapter bind response to requested group and selection/order',async()=>{
 const select={groupOccurrenceId:group.toUpperCase(),itemId:itemIds[0].toUpperCase(),expectedSelectedItemId:null};
 const moved={groupOccurrenceId:group,orderedItemIds:[itemIds[2],itemIds[1]]};
 expect(await fixture(choice).port.chooseMyGroupItem(select)).toEqual({ok:true,data:choice});
 expect(await fixture({...choice,id:id(99)}).port.chooseMyGroupItem(select)).toEqual(failed);
 const differentChoice={...choice,selectedItemId:itemIds[1],items:items.map((v,i)=>i===1?{...v,occurrenceId:id(21),status:'pending'}:v)};
 expect(await fixture(differentChoice).port.chooseMyGroupItem(select)).toEqual(failed);
 expect(await fixture(reorder).port.chooseMyGroupItem(select)).toEqual(failed);
 expect(await fixture(reorder).port.reorderMyGroup(moved)).toEqual({ok:true,data:reorder});
 expect(await fixture({...reorder,id:id(99)}).port.reorderMyGroup(moved)).toEqual(failed);
 expect(await fixture(reorder).port.reorderMyGroup({...moved,orderedItemIds:[itemIds[1],itemIds[2]]})).toEqual(failed);
 expect(await fixture(choice).port.reorderMyGroup(moved)).toEqual(failed);
});
