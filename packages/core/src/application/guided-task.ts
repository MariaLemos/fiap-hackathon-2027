import type { Result } from './family-access';
import { taskCategories,taskIcons,type TaskCategory,type TaskIcon } from './task-definition';
import { occurrenceStatuses,validOptionalConfirmation,validOptionalAttempt,type AttemptMetadata,type OccurrenceStatus,type ConfirmationProvenance } from './routine-read';
export type GuidedStep={id:string;instruction:string;position:number;durationMinutes:number|null;done:boolean};
export type GuidedTask=AttemptMetadata&{id:string;title:string;description:string|null;category:TaskCategory;iconKey:TaskIcon;status:OccurrenceStatus;durationMinutes:number|null;steps:GuidedStep[];confirmation?:ConfirmationProvenance|null};
export interface GuidedTaskPort{
 getMyTask(input:{occurrenceId:string}):Promise<Result<GuidedTask>>;
 startMyTask(input:{occurrenceId:string}):Promise<Result<GuidedTask>>;
 completeMyTaskStep(input:{occurrenceId:string;stepId:string}):Promise<Result<GuidedTask>>;
}
const object=(o:unknown):o is Record<string,unknown>=>typeof o==='object'&&o!==null&&!Array.isArray(o);
export const validOccurrenceId=(o:unknown):o is string=>typeof o==='string'&&o.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o);
export const canonicalOccurrenceId=(o:unknown):string|undefined=>validOccurrenceId(o)?o.toLowerCase():undefined;
const oneOf=(o:unknown,values:readonly string[])=>typeof o==='string'&&values.includes(o);
const text=(o:unknown,max:number)=>typeof o==='string'&&o.trim().length>0&&[...o].length<=max;
const duration=(o:unknown)=>o===null||(typeof o==='number'&&Number.isInteger(o)&&o>0&&o<=2147483647);
function validStep(o:unknown):o is GuidedStep{
 return object(o)&&validOccurrenceId(o.id)&&text(o.instruction,500)&&typeof o.position==='number'&&Number.isInteger(o.position)&&o.position>=1&&o.position<=50&&duration(o.durationMinutes)&&typeof o.done==='boolean';
}
export function validGuidedTask(o:unknown):o is GuidedTask{
 if(!object(o)||!validOccurrenceId(o.id)||!text(o.title,120)||!(o.description===null||typeof o.description==='string'&&[...o.description].length<=1000)||
  !oneOf(o.category,taskCategories)||!oneOf(o.iconKey,taskIcons)||!oneOf(o.status,occurrenceStatuses)||!duration(o.durationMinutes)||
  !validOptionalConfirmation(o.confirmation,o.status)||!validOptionalAttempt(o)||!Array.isArray(o.steps)||o.steps.length>50||!o.steps.every(validStep))return false;
 const steps=o.steps as GuidedStep[];
 return new Set(steps.map(s=>s.id.toLowerCase())).size===steps.length&&steps.every((s,i)=>s.position===i+1&&(!s.done||i===0||steps[i-1].done));
}
export function currentGuidedStep(task:GuidedTask):GuidedStep|undefined{return task.steps.find(s=>!s.done);}
export function createGuidedTaskUseCases(port:GuidedTaskPort):GuidedTaskPort{
 const invalid=()=>Promise.resolve({ok:false,error:'validation_error'} as const);
 return {
  getMyTask:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId);return occurrenceId?port.getMyTask({occurrenceId}):invalid();},
  startMyTask:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId);return occurrenceId?port.startMyTask({occurrenceId}):invalid();},
  completeMyTaskStep:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId),stepId=canonicalOccurrenceId(input.stepId);return occurrenceId&&stepId?port.completeMyTaskStep({occurrenceId,stepId}):invalid();}
 };
}
