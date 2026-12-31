import type { Result } from './family-access';
import { taskCategories,taskIcons,taskPeriods,validLocalDate,type TaskCategory,type TaskIcon,type TaskPeriod } from './task-definition';

export const occurrenceStatuses=['pending','in_progress','awaiting_approval','completed','returned','cancelled'] as const;
export type OccurrenceStatus=typeof occurrenceStatuses[number];
export type ConfirmationProvenance={actorName:string;actorKind:'child'|'guardian';confirmedAt:string;timezone:string};
export type ReturnFeedback={feedback:string;actorName:string;returnedAt:string};
export type AttemptMetadata={attemptId?:string;attemptNumber?:number;latestReturn?:ReturnFeedback};
export type OccurrenceSummary=AttemptMetadata&{
 id:string;scheduledDate:string;scheduledTime:string|null;dayPeriod:TaskPeriod|null;
 title:string;category:TaskCategory;iconKey:TaskIcon;status:OccurrenceStatus;confirmation?:ConfirmationProvenance|null;
};
type RoutineEnvelope={localDate:string;timezone:string;occurrences:OccurrenceSummary[]};
/** Legacy servers omit pastRetries; this list is never part of a guardian week. */
export type ChildDay=RoutineEnvelope&{pastRetries?:OccurrenceSummary[]};
export type ChildWeek=RoutineEnvelope&{weekStart:string;weekEnd:string};
export interface RoutineReadPort{
 getMyDay():Promise<Result<ChildDay>>;
 getChildWeek(input:{familyId:string;childId:string;weekStart?:string}):Promise<Result<ChildWeek>>;
}
const object=(o:unknown):o is Record<string,unknown>=>typeof o==='object'&&o!==null&&!Array.isArray(o);
const id=(o:unknown):o is string=>typeof o==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o);
const oneOf=(o:unknown,values:readonly string[])=>typeof o==='string'&&values.includes(o);
const time=(o:unknown)=>typeof o==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(o);
/** Calendar arithmetic only: UTC is a neutral representation of YYYY-MM-DD, not the family clock. */
export function addLocalDays(date:string,days:number):string{
 const value=new Date(date+'T00:00:00Z');value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);
}
export function isMonday(date:unknown):date is string{return validLocalDate(date)&&new Date(date+'T00:00:00Z').getUTCDay()===1;}
/** Missing/null provenance is legacy absence; never infer it from status or points. */
export function validOptionalConfirmation(value:unknown,status:unknown):boolean{
 if(value===undefined||value===null)return true;
 if(status!=='completed'||!object(value)||typeof value.actorName!=='string'||value.actorName.trim().length===0||
  [...value.actorName].length>100||!oneOf(value.actorKind,['child','guardian'])||!timezone(value.timezone)||
  typeof value.confirmedAt!=='string'||value.confirmedAt.length>32)return false;
 const stamp=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value.confirmedAt);
 return stamp!==null&&validLocalDate(stamp[1])&&Number.isFinite(Date.parse(value.confirmedAt));
}
export function validOptionalAttempt(o:Record<string,unknown>):boolean{
 if(o.attemptId===undefined&&o.attemptNumber===undefined)return o.latestReturn===undefined;
 if(!id(o.attemptId)||typeof o.attemptNumber!=='number'||!Number.isInteger(o.attemptNumber)||o.attemptNumber<1||o.attemptNumber>2147483647)return false;
 const r=o.latestReturn;
 if(r===undefined)return o.attemptNumber===1&&o.status!=='returned';
 if(o.attemptNumber===1?o.status!=='returned':!oneOf(o.status,['returned','in_progress','awaiting_approval','completed']))return false;
 if(!object(r)||typeof r.feedback!=='string'||!r.feedback.trim()||[...r.feedback].length>500||typeof r.actorName!=='string'||!r.actorName.trim()||[...r.actorName].length>100||typeof r.returnedAt!=='string'||r.returnedAt.length>32)return false;
 const stamp=/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(r.returnedAt);
 return stamp!==null&&validLocalDate(stamp[1])&&Number.isFinite(Date.parse(r.returnedAt));
}
export function validOccurrenceSummary(o:unknown):o is OccurrenceSummary{
 return object(o)&&id(o.id)&&validLocalDate(o.scheduledDate)&&typeof o.title==='string'&&o.title.trim().length>0&&
 oneOf(o.category,taskCategories)&&oneOf(o.iconKey,taskIcons)&&oneOf(o.status,occurrenceStatuses)&&validOptionalConfirmation(o.confirmation,o.status)&&validOptionalAttempt(o)&&
 ((o.scheduledTime===null&&oneOf(o.dayPeriod,taskPeriods))||(time(o.scheduledTime)&&o.dayPeriod===null));
}
// Server validates against PostgreSQL timezone names and supplies local dates.
// Device ICU may not know the same names; this decoder checks only the wire shape.
const timezone=(o:unknown):o is string=>typeof o==='string'&&o.length>0&&o.length<=64&&!/[\s\u0000-\u001f\u007f-\u009f]/u.test(o);
function validEnvelope(o:unknown):o is RoutineEnvelope&Record<string,unknown>{
 return object(o)&&validLocalDate(o.localDate)&&timezone(o.timezone)&&Array.isArray(o.occurrences)&&o.occurrences.every(validOccurrenceSummary)&&
 new Set(o.occurrences.map(v=>v.id.toLowerCase())).size===o.occurrences.length;
}
export function validChildDay(o:unknown):o is ChildDay{
 if(!object(o)||!validEnvelope(o)||!o.occurrences.every(v=>v.scheduledDate===o.localDate))return false;
 const retries=o.pastRetries;
 if(retries===undefined)return true;
 if(!Array.isArray(retries)||!retries.every((v,i)=>validOccurrenceSummary(v)&&v.scheduledDate<o.localDate&&
   id(v.attemptId)&&typeof v.attemptNumber==='number'&&v.latestReturn!==undefined&&
   (v.status==='returned'||(v.status==='in_progress'&&v.attemptNumber>1))&&
   (i===0||v.scheduledDate>=retries[i-1].scheduledDate)))return false;
 return new Set([...o.occurrences,...retries].map(v=>v.id.toLowerCase())).size===o.occurrences.length+retries.length;
}
export function validChildWeek(o:unknown):o is ChildWeek{
 if(!object(o)||o.pastRetries!==undefined)return false;
 const {weekStart,weekEnd}=o;
 if(!isMonday(weekStart)||!validLocalDate(weekEnd)||!validEnvelope(o))return false;
 return weekEnd===addLocalDays(weekStart,6)&&o.occurrences.every(v=>v.scheduledDate>=weekStart&&v.scheduledDate<=weekEnd);
}
export function createRoutineReadUseCases(port:RoutineReadPort):RoutineReadPort{
 return {getMyDay:()=>port.getMyDay(),getChildWeek:input=>id(input.familyId)&&id(input.childId)&&(input.weekStart===undefined||isMonday(input.weekStart))?
 port.getChildWeek(input):Promise.resolve({ok:false,error:'validation_error'})};
}
export function occurrencePeriod(o:OccurrenceSummary):TaskPeriod{
 if(o.dayPeriod)return o.dayPeriod;
 const hours=Number(o.scheduledTime?.slice(0,2));return hours<12?'morning':hours<18?'afternoon':'evening';
}
export function orderedOccurrences(values:readonly OccurrenceSummary[]):OccurrenceSummary[]{
 return values.filter(o=>o.status!=='cancelled').slice().sort((a,b)=>a.scheduledDate.localeCompare(b.scheduledDate)||
 taskPeriods.indexOf(occurrencePeriod(a))-taskPeriods.indexOf(occurrencePeriod(b))||
 (a.scheduledTime??'99:99').localeCompare(b.scheduledTime??'99:99')); // Stable sort preserves server order for tied slots.
}
export function highlightedOccurrence(values:readonly OccurrenceSummary[]):OccurrenceSummary|undefined{
 const ordered=orderedOccurrences(values);
 return ordered.find(o=>o.status==='in_progress')??ordered.find(o=>o.status==='pending'||o.status==='returned');
}
export function weeklyCounts(values:readonly OccurrenceSummary[]){
 return values.reduce((totals,o)=>{if(o.status==='completed')totals.completed++;else if(o.status==='awaiting_approval')totals.awaiting++;else if(o.status!=='cancelled')totals.pending++;return totals;},{completed:0,pending:0,awaiting:0});
}
