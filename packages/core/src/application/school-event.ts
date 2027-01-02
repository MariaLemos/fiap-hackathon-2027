import type { Result } from './family-access';
import { canonicalOccurrenceId, validOccurrenceId } from './guided-task';
import { validLocalDate } from './task-definition';

export const schoolEventTypes = ['exam','assignment','presentation','trip','other'] as const;
export type SchoolEventType = typeof schoolEventTypes[number];
export type SchoolEventActor = {id:string;kind:'child'|'guardian'};
export type SchoolEvent = {
  id:string; familyId:string; creatorId:string; creatorKind:SchoolEventActor['kind'];
  title:string; eventType:SchoolEventType; description:string|null; date:string; time:string|null;
  participantIds:string[]; version:string; createdAt:string; updatedAt:string; cancelledAt:string|null;
};
export type SchoolEventCursor = {date:string; id:string};
export type SchoolEventList = {familyId:string;childId:string|null;from:string;to:string;events:SchoolEvent[]};
type Scope = {familyId:string;viewer:SchoolEventActor};
/** The viewer is a local response-scope guard, not an authority sent to the server. */
export type ListSchoolEventsInput = Scope & {childId:string|null;from:string;to:string;limit?:number;after?:SchoolEventCursor};
export type SchoolEventDraft = {title:string;eventType:SchoolEventType;description:string|null;date:string;time:string|null;participantIds:string[]};
export type SaveSchoolEventInput = Scope & SchoolEventDraft & {eventId:string} & (
  | {expectedVersion?:undefined;originalAuthor?:undefined}
  | {expectedVersion:string;originalAuthor:SchoolEventActor}
);
export type CancelSchoolEventInput = Scope & {eventId:string;expectedVersion:string;originalAuthor:SchoolEventActor};
export interface SchoolEventPort {
  listSchoolEvents(input:ListSchoolEventsInput):Promise<Result<SchoolEventList>>;
  saveSchoolEvent(input:SaveSchoolEventInput):Promise<Result<SchoolEvent>>;
  cancelSchoolEvent(input:CancelSchoolEventInput):Promise<Result<SchoolEvent>>;
}

const MAX_VERSION=9223372036854775807n;
export const SCHOOL_EVENT_PAGE_LIMIT=100;
export const SCHOOL_EVENT_PARTICIPANT_LIMIT=100;
const object=(o:unknown):o is Record<string,unknown>=>typeof o==='object'&&o!==null&&!Array.isArray(o);
const kind=(o:unknown):o is SchoolEventActor['kind']=>o==='child'||o==='guardian';
export const sameSchoolEventId=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
export function validSchoolEventVersion(o:unknown):o is string{
 return typeof o==='string'&&/^[1-9][0-9]{0,18}$/.test(o)&&BigInt(o)<=MAX_VERSION;
}
export function validSchoolEventDate(o:unknown):o is string{
 return validLocalDate(o)&&o.slice(0,4)!=='0000';
}
export function validSchoolEventTime(o:unknown):o is string|null{
 return o===null||typeof o==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(o);
}
export function validSchoolEventRange(from:unknown,to:unknown):boolean{
 if(!validSchoolEventDate(from)||!validSchoolEventDate(to)||from>to)return false;
 return (Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000<=30;
}
export const validSchoolEventType=(o:unknown):o is SchoolEventType=>typeof o==='string'&&schoolEventTypes.some(t=>t===o);
const text=(o:unknown,max:number):o is string=>typeof o==='string'&&[...o].length<=max&&!o.includes('\u0000');
function title(o:unknown):o is string{return text(o,120)&&o.trim()===o&&o.length>0;}
function description(o:unknown):o is string|null{return o===null||text(o,1000)&&o.length>0&&o.trim()===o;}
function timestamp(o:unknown):o is string{
 if(typeof o!=='string'||o.length>32)return false;
 const m=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(o);
 return m!==null&&validSchoolEventDate(m[1])&&Number.isFinite(Date.parse(o));
}
function actor(o:unknown):o is SchoolEventActor{
 return object(o)&&validOccurrenceId(o.id)&&kind(o.kind);
}
function uniqueParticipants(o:unknown):o is string[]{
 return Array.isArray(o)&&o.length>=1&&o.length<=SCHOOL_EVENT_PARTICIPANT_LIMIT&&o.every(validOccurrenceId)&&
  new Set(o.map(p=>p.toLowerCase())).size===o.length;
}
const eventKeyCompare=(a:SchoolEventCursor,b:SchoolEventCursor)=>a.date<b.date?-1:a.date>b.date?1:
 a.id.toLowerCase()<b.id.toLowerCase()?-1:a.id.toLowerCase()>b.id.toLowerCase()?1:0;
export function validSchoolEvent(o:unknown):o is SchoolEvent{
 if(!object(o)||!validOccurrenceId(o.id)||!validOccurrenceId(o.familyId)||!validOccurrenceId(o.creatorId)||
  !kind(o.creatorKind)||!title(o.title)||!validSchoolEventType(o.eventType)||!description(o.description)||
  !validSchoolEventDate(o.date)||!validSchoolEventTime(o.time)||!uniqueParticipants(o.participantIds)||
  !validSchoolEventVersion(o.version)||!timestamp(o.createdAt)||!timestamp(o.updatedAt)||
  Date.parse(o.updatedAt)<Date.parse(o.createdAt))return false;
 if(o.cancelledAt!==null&&(!timestamp(o.cancelledAt)||Date.parse(o.cancelledAt)<Date.parse(o.createdAt)||
  o.cancelledAt!==o.updatedAt))return false;
 if(o.creatorKind==='child'&&(o.participantIds.length!==1||!sameSchoolEventId(o.participantIds[0],o.creatorId)))return false;
 // These are event DTOs, never task or point DTOs.
 return !('points' in o)&&!('status' in o)&&!('occurrenceId' in o);
}
export function validSchoolEventList(o:unknown):o is SchoolEventList{
 if(!object(o)||!validOccurrenceId(o.familyId)||!(o.childId===null||validOccurrenceId(o.childId))||
  !validSchoolEventDate(o.from)||!validSchoolEventDate(o.to)||!validSchoolEventRange(o.from,o.to)||
  !Array.isArray(o.events)||o.events.length>SCHOOL_EVENT_PAGE_LIMIT||!o.events.every(validSchoolEvent))return false;
 const familyId=o.familyId,childId=o.childId,from=o.from,to=o.to,events=o.events;
 return new Set(events.map(e=>e.id.toLowerCase())).size===events.length&&events.every((event,i)=>
  sameSchoolEventId(event.familyId,familyId)&&event.cancelledAt===null&&event.date>=from&&event.date<=to&&
  (childId===null||event.participantIds.some(p=>sameSchoolEventId(p,childId)))&&
  (i===0||eventKeyCompare(events[i-1],event)<0));
}
export function schoolEventForViewer(event:SchoolEvent,viewer:SchoolEventActor):boolean{
 return viewer.kind==='guardian'||event.participantIds.length===1&&sameSchoolEventId(event.participantIds[0],viewer.id)&&
  (event.creatorKind==='guardian'||sameSchoolEventId(event.creatorId,viewer.id));
}
export function schoolEventCanEdit(event:SchoolEvent,viewer:SchoolEventActor):boolean{
 return event.cancelledAt===null&&schoolEventForViewer(event,viewer)&&
  (viewer.kind==='guardian'||event.creatorKind==='child'&&sameSchoolEventId(event.creatorId,viewer.id));
}
export function schoolEventAfter(event:SchoolEvent,cursor:SchoolEventCursor):boolean{return eventKeyCompare(event,cursor)>0;}
const normalizeActor=(o:unknown):SchoolEventActor|undefined=>actor(o)?{id:o.id.toLowerCase(),kind:o.kind}:undefined;
function normalizedScope(o:Scope):Scope|undefined{
 const familyId=canonicalOccurrenceId(o.familyId),viewer=normalizeActor(o.viewer);
 return familyId&&viewer?{familyId,viewer}:undefined;
}
function normalizedParticipants(o:unknown):string[]|undefined{
 if(!Array.isArray(o)||!o.length||o.length>SCHOOL_EVENT_PARTICIPANT_LIMIT||!o.every(validOccurrenceId))return undefined;
 return [...new Set(o.map(p=>p.toLowerCase()))].sort();
}
const invalid=()=>Promise.resolve({ok:false,error:'validation_error'} as const);
export function createSchoolEventUseCases(port:SchoolEventPort):SchoolEventPort{
 return {
  listSchoolEvents:input=>{
   const scope=normalizedScope(input),childId=input.childId===null?null:canonicalOccurrenceId(input.childId);
   const limit=input.limit??SCHOOL_EVENT_PAGE_LIMIT;
   if(!scope||childId===undefined||scope.viewer.kind==='child'&&childId!==scope.viewer.id||
    !validSchoolEventRange(input.from,input.to)||!Number.isInteger(limit)||limit<1||limit>SCHOOL_EVENT_PAGE_LIMIT)return invalid();
   const after=input.after;
   if(after!==undefined&&(!validSchoolEventDate(after.date)||after.date<input.from||after.date>input.to||!validOccurrenceId(after.id)))return invalid();
   return port.listSchoolEvents({...scope,childId,from:input.from,to:input.to,limit,
    ...(after!==undefined?{after:{date:after.date,id:after.id.toLowerCase()}}:{})});
  },
  saveSchoolEvent:input=>{
   const scope=normalizedScope(input),eventId=canonicalOccurrenceId(input.eventId),participantIds=normalizedParticipants(input.participantIds);
   const author=input.expectedVersion===undefined?scope?.viewer:normalizeActor(input.originalAuthor);
   const normalizedTitle=typeof input.title==='string'?input.title.trim():undefined;
   const normalizedDescription=typeof input.description==='string'?input.description.trim()||null:input.description;
   if(!scope||!eventId||!participantIds||!author||!title(normalizedTitle)||!description(normalizedDescription)||
    !validSchoolEventType(input.eventType)||!validSchoolEventDate(input.date)||!validSchoolEventTime(input.time)||
    (input.expectedVersion!==undefined&&(!validSchoolEventVersion(input.expectedVersion)||BigInt(input.expectedVersion)===MAX_VERSION))||
    (input.expectedVersion===undefined&&input.originalAuthor!==undefined)||
    (scope.viewer.kind==='child'&&(author.kind!=='child'||author.id!==scope.viewer.id))||
    (author.kind==='child'&&(participantIds.length!==1||participantIds[0]!==author.id)))return invalid();
   const value={...scope,eventId,title:normalizedTitle,eventType:input.eventType,description:normalizedDescription,date:input.date,time:input.time,participantIds};
   return input.expectedVersion===undefined?port.saveSchoolEvent(value):
    port.saveSchoolEvent({...value,expectedVersion:input.expectedVersion,originalAuthor:author});
  },
  cancelSchoolEvent:input=>{
   const scope=normalizedScope(input),eventId=canonicalOccurrenceId(input.eventId),author=normalizeActor(input.originalAuthor);
   return scope&&eventId&&author&&validSchoolEventVersion(input.expectedVersion)&&BigInt(input.expectedVersion)<MAX_VERSION&&
    (scope.viewer.kind==='guardian'||author.kind==='child'&&author.id===scope.viewer.id)?
    port.cancelSchoolEvent({...scope,eventId,expectedVersion:input.expectedVersion,originalAuthor:author}):invalid();
  }
 };
}
/** Date and time ordering is presentation-only; cursor always date/id. Untimed events remain untimed. */
export function orderedSchoolEvents(events:readonly SchoolEvent[]):SchoolEvent[]{
 return events.filter(e=>e.cancelledAt===null).slice().sort((a,b)=>a.date.localeCompare(b.date)||
  (a.time??'99:99').localeCompare(b.time??'99:99')||eventKeyCompare(a,b));
}
