import type { Result } from './family-access';

export const taskCategories = ['routine','school','wellbeing','home','other'] as const;
export const taskIcons = ['star','book','tooth','home','sports','sleep','meal'] as const;
export const taskRecurrences = ['once','daily','weekly'] as const;
export const taskPeriods = ['morning','afternoon','evening'] as const;
export const taskConfirmations = ['self','guardian'] as const;
export type TaskCategory = typeof taskCategories[number];
export type TaskIcon = typeof taskIcons[number];
export type TaskRecurrence = typeof taskRecurrences[number];
export type TaskPeriod = typeof taskPeriods[number];
export type TaskConfirmation = typeof taskConfirmations[number];
export type TaskStepDraft = { instruction: string; durationMinutes: number | null };
export type TaskDraft = {
  title: string; description: string | null; category: TaskCategory; iconKey: TaskIcon;
  durationMinutes: number | null; points: number; confirmationMode: TaskConfirmation;
  recurrence: TaskRecurrence; startsOn: string; endsOn: string | null; weekdays: number[] | null;
  scheduledTime: string | null; dayPeriod: TaskPeriod | null;
  childIds: string[]; steps: TaskStepDraft[];
};
export type TaskDefinition = TaskDraft & { id: string; familyId: string };
export interface TaskDefinitionPort {
  listTaskDefinitions(input: { familyId: string; childId?: string }): Promise<Result<TaskDefinition[]>>;
  saveTaskDefinition(input: { familyId: string; taskId: string | null; draft: TaskDraft }): Promise<Result<TaskDefinition>>;
  archiveTaskDefinition(input: { familyId: string; taskId: string }): Promise<Result<null>>;
  refreshTaskOccurrences(input: { familyId: string }): Promise<Result<number>>;
}
const uuid=(value: unknown): value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const object=(value: unknown): value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const oneOf=(value: unknown, allowed: readonly string[])=>typeof value==='string'&&allowed.includes(value);
const text=(value: unknown,min: number,max: number)=>{
  if(typeof value!=='string')return false;
  // PostgreSQL length(text) counts Unicode code points, not UTF-16 code units.
  const length=[...value.trim()].length;
  return length>=min&&length<=max;
};
const whole=(value: unknown,min: number)=>typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=2147483647;
const nullableDuration=(value: unknown)=>value===null||whole(value,1);
export function validLocalDate(value: unknown): value is string {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
export function validTaskDraft(o: unknown): o is TaskDraft {
  if(!object(o)||!text(o.title,1,120)||!(o.description===null||text(o.description,0,1000))
    ||!oneOf(o.category,taskCategories)||!oneOf(o.iconKey,taskIcons)||!nullableDuration(o.durationMinutes)
    ||!whole(o.points,0)||!oneOf(o.confirmationMode,taskConfirmations)||!oneOf(o.recurrence,taskRecurrences)
    ||!validLocalDate(o.startsOn)||!(o.endsOn===null||validLocalDate(o.endsOn)&&o.endsOn>=o.startsOn))return false;
  if(o.recurrence==='weekly'){
    if(!Array.isArray(o.weekdays)||o.weekdays.length<1||o.weekdays.length>7||o.weekdays.some(d=>!whole(d,1)||d>7)
      ||new Set(o.weekdays).size!==o.weekdays.length)return false;
  }else if(o.weekdays!==null||o.recurrence==='once'&&o.endsOn!==null)return false;
  if(!((typeof o.scheduledTime==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(o.scheduledTime)&&o.dayPeriod===null)
    ||(o.scheduledTime===null&&oneOf(o.dayPeriod,taskPeriods))))return false;
  return Array.isArray(o.childIds)&&o.childIds.length>0&&o.childIds.length<=100&&o.childIds.every(uuid)
    &&new Set(o.childIds).size===o.childIds.length&&Array.isArray(o.steps)&&o.steps.length<=50
    &&o.steps.every(s=>object(s)&&text(s.instruction,1,500)&&nullableDuration(s.durationMinutes));
}
export function validTaskDefinition(o: unknown): o is TaskDefinition {
  return object(o)&&uuid(o.id)&&uuid(o.familyId)&&validTaskDraft(o);
}
const invalid=<T>(): Promise<Result<T>>=>Promise.resolve({ok:false,error:'validation_error'});
export function createTaskDefinitionUseCases(port: TaskDefinitionPort): TaskDefinitionPort {
 return {
  listTaskDefinitions: input=>uuid(input.familyId)&&(input.childId===undefined||uuid(input.childId))?port.listTaskDefinitions(input):invalid(),
  saveTaskDefinition: input=>uuid(input.familyId)&&(input.taskId===null||uuid(input.taskId))&&validTaskDraft(input.draft)?port.saveTaskDefinition(input):invalid(),
  archiveTaskDefinition: input=>uuid(input.familyId)&&uuid(input.taskId)?port.archiveTaskDefinition(input):invalid(),
  refreshTaskOccurrences: input=>uuid(input.familyId)?port.refreshTaskOccurrences(input):invalid(),
 };
}
