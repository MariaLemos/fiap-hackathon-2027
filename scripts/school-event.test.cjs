const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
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
const school=load('packages/core/src/application/school-event.ts',{'./guided-task':guided,'./task-definition':task});
const {createSchoolEventRpcPort}=load('packages/infrastructure/src/school-event-adapter.ts',{'@hackathon/core':school});

// Runtime assertions below also run in the dependency-free local Node VM smoke.
const family='aaaaaaaa-0000-4000-8000-000000000001',child='bbbbbbbb-0000-4000-8000-000000000002',
 sibling='cccccccc-0000-4000-8000-000000000003',eventId='dddddddd-0000-4000-8000-000000000004',
 event2='eeeeeeee-0000-4000-8000-000000000005',guardian='ffffffff-0000-4000-8000-000000000006';
const now='2026-12-31T23:30:00.123456-03:00',later='2027-01-01T00:01:00.123456-03:00';
const adult={id:guardian,kind:'guardian'},kid={id:child,kind:'child'};
const event={id:eventId,familyId:family,creatorId:guardian,creatorKind:'guardian',title:'Prova',eventType:'exam',
 description:null,date:'2027-01-01',time:null,participantIds:[child,sibling],version:'1',createdAt:now,updatedAt:now,cancelledAt:null};
const own={...event,creatorId:child,creatorKind:'child',participantIds:[child]};
const childProjection={...event,participantIds:[child]};
const range={from:'2026-12-31',to:'2027-01-30'};
const unavailable={ok:false,error:'unavailable'},invalid={ok:false,error:'validation_error'};
const equal=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
function fixture(response){
 const calls=[];
 const port=createSchoolEventRpcPort(async(name,args,valid)=>{
  calls.push([name,args]);return valid(response)?{ok:true,data:response}:unavailable;
 });
 return {calls,port};
}
const list=(viewer=adult,childId=null)=>({familyId:family,viewer,childId,...range});
const draft={familyId:family,viewer:adult,eventId,title:' Prova ',eventType:'exam',description:'  ',date:event.date,time:null,
 participantIds:[sibling,child.toUpperCase(),child]};
const envelope=(events,childId=null)=>({familyId:family,childId,...range,events});

test('local date/time, types, exact version and event invariants',()=>{
 assert(school.validSchoolEvent(event));assert(school.validSchoolEvent(own));
 for(const d of ['0000-01-01','2027-02-29','2026-12-32','2027-01-01T00:00:00Z','infinity'])assert(!school.validSchoolEventDate(d));
 assert(school.validSchoolEventDate('2028-02-29'));
 assert(school.validSchoolEventRange(range.from,range.to));
 assert(!school.validSchoolEventRange(range.from,'2027-01-31'));
 assert(!school.validSchoolEventRange(range.to,range.from));
 for(const time of ['24:00','01:60','08:30:00','8:30','00:00Z'])assert(!school.validSchoolEventTime(time));
 for(const time of [null,'00:00','23:59'])assert(school.validSchoolEventTime(time));
 for(const bad of [{title:' '},{title:'x'.repeat(121)},{description:'  '},{description:'x'.repeat(1001)},{eventType:'unknown'},{date:'0000-01-01'},
  {time:'12:30:01'},{version:'01'},{version:'9223372036854775808'},{participantIds:[]},{participantIds:[child,child.toUpperCase()]},
  {creatorKind:'child'},{createdAt:'2027-02-30T00:00:00Z'},{updatedAt:'2026-12-30T00:00:00Z'},
  {cancelledAt:later},{points:0},{status:'completed'},{occurrenceId:eventId}])assert(!school.validSchoolEvent({...event,...bad}),JSON.stringify(bad));
 assert(school.validSchoolEvent({...event,version:'2',updatedAt:later,cancelledAt:later}));
 assert(school.validSchoolEvent({...event,version:'9007199254740993'}));
});
test('guardian list binds family, child, date range, ordering and pagination',async()=>{
 const data=envelope([event]);
 const {port,calls}=fixture(data);
 equal(await port.listSchoolEvents({...list(),familyId:family.toUpperCase(),limit:1}),{ok:true,data});
 equal(calls[0],['list_school_events',{p_family_id:family,p_child_id:null,p_from:range.from,p_to:range.to,
  p_limit:1,p_after_date:null,p_after_id:null}]);
 const second={...event,id:event2};
 const page=fixture(envelope([second]));
 equal(await page.port.listSchoolEvents({...list(),after:{date:event.date,id:eventId.toUpperCase()}}),{ok:true,data:envelope([second])});
 equal(page.calls[0][1].p_after_id,eventId);
 equal(await fixture(data).port.listSchoolEvents({...list(),after:{date:event.date,id:eventId}}),unavailable);
 for(const malformed of [envelope([event,event]),envelope([second,event]),envelope([{...event,date:'2027-02-01'}]),
  envelope([{...event,familyId:child}]),envelope([{...event,cancelledAt:later,updatedAt:later}]),{...data,familyId:child},
  {...data,from:'2027-01-01'},{...data,childId:child}])equal(await fixture(malformed).port.listSchoolEvents(list()),unavailable);
 equal(await fixture(envelope([event,second])).port.listSchoolEvents({...list(),limit:1}),unavailable);
 for(const malformed of [{...list(),from:'2027-01-31'},{...list(),limit:101},{...list(),after:{date:'2027-02-01',id:eventId}},
  {...list(),after:{date:event.date,id:'bad'}}])equal(await port.listSchoolEvents(malformed),invalid);
 equal(calls.length,1);
});
test('child reads only own projection and cannot use sibling or guardian-wide query',async()=>{
 const data=envelope([childProjection],child);
 const {port,calls}=fixture(data);
 equal(await port.listSchoolEvents(list(kid,child)),{ok:true,data});
 for(const malformed of [envelope([event],child),envelope([{...childProjection,participantIds:[sibling]}],child),
  envelope([{...own,creatorId:sibling,participantIds:[sibling]}],child)])equal(await fixture(malformed).port.listSchoolEvents(list(kid,child)),unavailable);
 equal(await port.listSchoolEvents(list(kid,sibling)),invalid);
 equal(await port.listSchoolEvents(list(kid,null)),invalid);
 equal(calls.length,1);
 assert(!school.schoolEventCanEdit(childProjection,kid));
 assert(school.schoolEventCanEdit(own,kid));
 assert(school.schoolEventCanEdit(own,adult));
});
test('create UUID and normalized participants are stable, no coercion or repeat on transport error',async()=>{
 const {port,calls}=fixture(event);
 equal(await port.saveSchoolEvent(draft),{ok:true,data:event});
 equal(calls[0],['save_school_event',{p_family_id:family,p_event_id:eventId,p_expected_version:null,p_title:'Prova',
  p_event_type:'exam',p_description:null,p_date:event.date,p_time:null,p_participant_ids:[child,sibling]}]);
 for(const malformed of [{...event,id:event2},{...event,version:'2'},{...event,creatorId:sibling},{...event,participantIds:[child]},
  {...event,date:'2027-01-02'},{...event,time:'00:00'},{...event,title:'Diferente'}])equal(await fixture(malformed).port.saveSchoolEvent(draft),unavailable);
 for(const malformed of [{...draft,eventId:'bad'},{...draft,participantIds:[]},{...draft,participantIds:[child,'bad']},
  {...draft,expectedVersion:'1'},{...draft,date:'0000-01-01'},{...draft,time:'24:00'},{...draft,description:'x'.repeat(1001)}])
  equal(await port.saveSchoolEvent(malformed),invalid);
 equal(calls.length,1);
 const attempts=[];
 const transport=createSchoolEventRpcPort(async(name,args)=>{attempts.push([name,args]);return unavailable;});
 equal(await transport.saveSchoolEvent(draft),unavailable);equal(attempts.length,1);
 equal(await transport.saveSchoolEvent(draft),unavailable);equal(attempts[0],attempts[1]);
});
test('child authorship cannot be expanded or changed, including adult edit',async()=>{
 const childDraft={...draft,viewer:kid,participantIds:[child]};
 equal(await fixture(own).port.saveSchoolEvent(childDraft),{ok:true,data:own});
 const {port,calls}=fixture(own);
 equal(await port.saveSchoolEvent({...childDraft,participantIds:[child,sibling]}),invalid);
 equal(await port.saveSchoolEvent({...childDraft,expectedVersion:'1',originalAuthor:adult}),invalid);
 equal(await port.saveSchoolEvent({...draft,expectedVersion:'1',originalAuthor:kid}),invalid);
 equal(calls.length,0);
 const edit={...draft,participantIds:[child],expectedVersion:'1',originalAuthor:kid,date:'2027-01-02'};
 const changed={...own,date:'2027-01-02',version:'2',updatedAt:later};
 equal(await fixture(changed).port.saveSchoolEvent(edit),{ok:true,data:changed});
 equal(await fixture({...changed,creatorId:guardian,creatorKind:'guardian'}).port.saveSchoolEvent(edit),unavailable);
 equal(await fixture({...changed,version:'1'}).port.saveSchoolEvent(edit),unavailable);
 const cancel={familyId:family,eventId,viewer:adult,originalAuthor:kid,expectedVersion:'2'};
 const cancelled={...changed,version:'3',cancelledAt:later,updatedAt:later};
 const cancellation=fixture(cancelled);
 equal(await cancellation.port.cancelSchoolEvent(cancel),{ok:true,data:cancelled});
 equal(await cancellation.port.cancelSchoolEvent(cancel),{ok:true,data:cancelled});
 equal(cancellation.calls[0],cancellation.calls[1]);
 equal(await fixture(changed).port.cancelSchoolEvent(cancel),unavailable);
 equal(await cancellation.port.cancelSchoolEvent({...cancel,viewer:kid,originalAuthor:adult}),invalid);
 assert(!school.schoolEventCanEdit(cancelled,adult));
});
test('timeline presentation keeps untimed events separate, ignores cancelled events without mutation',()=>{
 const times=[event,{...event,id:event2,time:'08:30'},{...event,id:sibling,version:'2',updatedAt:later,cancelledAt:later}];
 const ordered=school.orderedSchoolEvents(times);
 equal(ordered.map(e=>e.id),[event2,eventId]);equal(times.map(e=>e.id),[eventId,event2,sibling]);
 equal(ordered[1].time,null);
});
