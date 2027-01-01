const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ts=require('node:module').createRequire(path.join(__dirname,'../apps/web/package.json'))('typescript');
function load(relative,imports={},intl=Intl){
 const source=fs.readFileSync(path.join(__dirname,'..',relative),'utf8');
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const exports={};vm.runInNewContext(js.outputText,{exports,require:n=>{if(!(n in imports))throw Error(n);return imports[n];},Date,Set,Intl:intl});
 return exports;
}
const core=load('packages/core/src/application/routine-read.ts',{'./task-definition':load('packages/core/src/application/task-definition.ts')});
const {createRoutineRpcPort}=load('packages/infrastructure/src/routine-read-adapter.ts',{'@hackathon/core':core});
const familyId='00000000-0000-4000-8000-000000000001',childId='00000000-0000-4000-8000-000000000002';
const first={id:'00000000-0000-4000-8000-000000000003',title:'Leitura',scheduledDate:'2026-12-28',scheduledTime:'08:00',dayPeriod:null,category:'school',iconKey:'book',status:'pending'};
const alternate=(index,patch)=>({...first,id:'00000000-0000-4000-8000-00000000000'+index,...patch});
const day={localDate:'2026-12-28',timezone:'America/Sao_Paulo',occurrences:[first]};
const week={...day,weekStart:'2026-12-28',weekEnd:'2027-01-03'};
test('decode day/week snapshots strictly, including calendar and schedule boundary',()=>{
 expect(core.validChildDay(day)).toBe(true);expect(core.validChildWeek(week)).toBe(true);
 for(const patch of [{scheduledTime:'24:00'},{scheduledTime:'09:00:00'},{dayPeriod:'morning'},{status:'done'},{iconKey:'fake'},{scheduledDate:'2026-12-29'},{id:'invalid'}]){
  expect(core.validChildDay({...day,occurrences:[{...first,...patch}]})).toBe(false);
 }
 expect(core.validChildDay({...day,occurrences:[first,first]})).toBe(false);
 expect(core.validChildWeek({...week,weekStart:'2026-12-29'})).toBe(false);
 expect(core.validChildWeek({...week,weekEnd:'2027-01-04'})).toBe(false);
 expect(core.validChildWeek({...week,occurrences:[{...first,scheduledDate:'2027-01-04'}]})).toBe(false);
 expect(core.addLocalDays('2026-10-31',2)).toBe('2026-11-02');
});
test('period, stable single highlight, and summary use snapshots without cancelled obligations',()=>{
 const values=[alternate(4,{scheduledTime:'12:00',status:'awaiting_approval'}),alternate(5,{scheduledTime:'18:00',status:'completed'}),first,alternate(6,{scheduledTime:null,dayPeriod:'morning',status:'returned'}),alternate(7,{status:'cancelled'}),alternate(8,{scheduledTime:'23:59',status:'in_progress'})];
 expect(core.occurrencePeriod(first)).toBe('morning');expect(core.occurrencePeriod(values[0])).toBe('afternoon');expect(core.occurrencePeriod(values[1])).toBe('evening');
 expect(core.weeklyCounts(values)).toEqual({completed:1,pending:3,awaiting:1});
 expect(core.highlightedOccurrence(values).id).toBe(values[5].id);
 expect(core.highlightedOccurrence(values.slice(0,5)).id).toBe(first.id);
 expect(core.highlightedOccurrence(values.slice(0,2))).toBeUndefined();
 expect(core.orderedOccurrences(values).some(o=>o.status==='cancelled')).toBe(false);
});
test('read-only adapter sends no child identity to my day; rejects non-Monday before RPC',async()=>{
 const call=jest.fn(async(name,args,decode)=>{const data=name==='get_my_day'?day:week;return decode(data)?{ok:true,data}:{ok:false,error:'unavailable'};});
 const port=core.createRoutineReadUseCases(createRoutineRpcPort(call));
 expect(await port.getChildWeek({familyId,childId,weekStart:'2026-12-29'})).toEqual({ok:false,error:'validation_error'});
 expect(call).not.toHaveBeenCalled();
 expect((await port.getMyDay()).ok).toBe(true);expect(call.mock.calls[0][0]).toBe('get_my_day');expect(call.mock.calls[0][1]).toEqual({});
 expect((await port.getChildWeek({familyId,childId})).ok).toBe(true);expect(call.mock.calls[1][1]).toEqual({p_family_id:familyId,p_child_id:childId,p_week_start:null});
});

test('server timezone is opaque metadata, independent of device ICU availability',()=>{
 const unsupported={DateTimeFormat:jest.fn(()=>{throw new RangeError('unsupported timezone');})};
 const isolated=load('packages/core/src/application/routine-read.ts',{'./task-definition':load('packages/core/src/application/task-definition.ts')},unsupported);
 expect(isolated.validChildDay({...day,timezone:'Factory'})).toBe(true);
 expect(isolated.validChildWeek({...week,timezone:'Factory'})).toBe(true);
 expect(unsupported.DateTimeFormat).not.toHaveBeenCalled();
 for(const timezone of [null,42,'',' ','UTC ','UTC\n','America/\tSao_Paulo','UTC\u0000','UTC\u007f','UTC\u0085','a'.repeat(65)]){
  expect(isolated.validChildDay({...day,timezone})).toBe(false);
  expect(isolated.validChildWeek({...week,timezone})).toBe(false);
 }
 expect(isolated.validChildWeek({...week,timezone:'Factory',weekEnd:'2027-01-04'})).toBe(false);
});

test('same scheduled slot keeps server-selected sequence, including featured task',()=>{
 const chosen=[alternate(9,{scheduledTime:null,dayPeriod:'morning'}),alternate(4,{scheduledTime:null,dayPeriod:'morning'}),alternate(6,{scheduledTime:null,dayPeriod:'morning'})];
 const values=[chosen[0],alternate(5,{scheduledTime:'18:00'}),chosen[1],alternate(7,{status:'cancelled'}),chosen[2],first];
 expect(core.orderedOccurrences(values).map(o=>o.id)).toEqual([first.id,...chosen.map(o=>o.id),values[1].id]);
 expect(core.highlightedOccurrence(chosen).id).toBe(chosen[0].id);
 expect(core.orderedOccurrences(chosen).map(o=>o.id)).toEqual(chosen.map(o=>o.id));
});

test('past retries are child-day only, strictly historical and token-bound without duplicating today',()=>{
 const feedback={feedback:'Tente novamente',actorName:'Responsável',returnedAt:'2026-12-28T12:00:00Z'};
 const returned=alternate(4,{id:'aaaaaaaa-0000-4000-8000-000000000024',scheduledDate:'2026-12-26',status:'returned',attemptId:'aaaaaaaa-0000-4000-8000-000000000004',attemptNumber:1,latestReturn:feedback});
 const resumed=alternate(5,{scheduledDate:'2026-12-27',status:'in_progress',attemptId:'aaaaaaaa-0000-4000-8000-000000000005',attemptNumber:2,latestReturn:feedback});
 expect(core.validChildDay(day)).toBe(true);
 expect(core.validChildDay({...day,pastRetries:[]})).toBe(true);
 expect(core.validChildDay({...day,pastRetries:[returned,resumed]})).toBe(true);
 expect(core.validChildWeek({...week,pastRetries:[]})).toBe(false);
 for(const pastRetries of [null,{},[resumed,returned],[returned,{...returned,id:returned.id.toUpperCase()}],
  [{...returned,id:first.id.toUpperCase()}],[{...returned,scheduledDate:day.localDate}],[{...returned,scheduledDate:'2026-12-29'}],
  [{...returned,attemptId:undefined}],[{...returned,latestReturn:undefined}],
  [{...resumed,attemptNumber:1,latestReturn:undefined}],[{...resumed,status:'awaiting_approval'}],
  [{...resumed,status:'completed'}],[{...returned,status:'cancelled'}],[{...returned,status:'pending'}]])
  expect(core.validChildDay({...day,pastRetries})).toBe(false);
});

test('legacy whitespace-only actor names use the explicit server fallback without dropping a day or week',async()=>{
 const confirmedAt='2026-12-28T12:00:00Z',returnedAt='2026-12-28T13:00:00Z';
 const completed=alternate(4,{status:'completed',confirmation:{actorName:'Responsável sem nome',actorKind:'guardian',confirmedAt,timezone:day.timezone}});
 const self=alternate(5,{status:'completed',confirmation:{actorName:'Criança sem nome',actorKind:'child',confirmedAt,timezone:day.timezone}});
 const returned=alternate(6,{status:'returned',attemptId:'aaaaaaaa-0000-4000-8000-000000000006',attemptNumber:1,latestReturn:{feedback:'Tente novamente',actorName:'Responsável sem nome',returnedAt}});
 const values=[first,completed,self,returned],snapshot={...day,occurrences:values},weekly={...week,occurrences:values};
 const rpc=createRoutineRpcPort(async(name,args,decode)=>{const data=name==='get_my_day'?snapshot:weekly;return decode(data)?{ok:true,data}:{ok:false,error:'unavailable'};});
 expect(await rpc.getMyDay()).toEqual({ok:true,data:snapshot});
 expect(await rpc.getChildWeek({familyId,childId})).toEqual({ok:true,data:weekly});
 expect(core.validChildDay({...snapshot,occurrences:[first,{...completed,confirmation:{...completed.confirmation,actorName:'  Ana Á  '}}]})).toBe(true);
 for(const invalid of ['','\t','\ufeff','\u00a0\u2003','\ufeff\t']){
  expect(core.validChildDay({...snapshot,occurrences:[first,{...completed,confirmation:{...completed.confirmation,actorName:invalid}}]})).toBe(false);
  expect(core.validChildWeek({...weekly,occurrences:[first,{...returned,latestReturn:{...returned.latestReturn,actorName:invalid}}]})).toBe(false);
 }
});
