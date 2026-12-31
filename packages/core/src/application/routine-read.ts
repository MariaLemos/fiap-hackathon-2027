import type { Result } from './family-access';
import { taskCategories,taskIcons,taskPeriods,validLocalDate,type TaskCategory,type TaskIcon,type TaskPeriod } from './task-definition';

export const occurrenceStatuses=['pending','in_progress','awaiting_approval','completed','returned','cancelled'] as const;
export type OccurrenceStatus=typeof occurrenceStatuses[number];
export type OccurrenceSummary={
 id:string;scheduledDate:string;scheduledTime:string|null;dayPeriod:TaskPeriod|null;
 title:string;category:TaskCategory;iconKey:TaskIcon;status:OccurrenceStatus;
};
export type ChildDay={localDate:string;timezone:string;occurrences:OccurrenceSummary[]};
export type ChildWeek=ChildDay&{weekStart:string;weekEnd:string};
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
export function validOccurrenceSummary(o:unknown):o is OccurrenceSummary{
 return object(o)&&id(o.id)&&validLocalDate(o.scheduledDate)&&typeof o.title==='string'&&o.title.trim().length>0&&
 oneOf(o.category,taskCategories)&&oneOf(o.iconKey,taskIcons)&&oneOf(o.status,occurrenceStatuses)&&
 ((o.scheduledTime===null&&oneOf(o.dayPeriod,taskPeriods))||(time(o.scheduledTime)&&o.dayPeriod===null));
}
// Server validates against PostgreSQL timezone names and supplies local dates.
// Device ICU may not know the same names; this decoder checks only the wire shape.
const timezone=(o:unknown):o is string=>typeof o==='string'&&o.length>0&&o.length<=64&&!/[\s\u0000-\u001f\u007f-\u009f]/u.test(o);
function validEnvelope(o:unknown):o is ChildDay{
 return object(o)&&validLocalDate(o.localDate)&&timezone(o.timezone)&&Array.isArray(o.occurrences)&&o.occurrences.every(validOccurrenceSummary)&&
 new Set(o.occurrences.map(v=>v.id)).size===o.occurrences.length;
}
export function validChildDay(o:unknown):o is ChildDay{return validEnvelope(o)&&o.occurrences.every(v=>v.scheduledDate===o.localDate);}
export function validChildWeek(o:unknown):o is ChildWeek{
 if(!object(o))return false;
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
