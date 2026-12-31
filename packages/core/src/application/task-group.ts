import type { Result } from './family-access';
import { taskCategories, taskIcons, taskPeriods, taskRecurrences, taskConfirmations, validLocalDate, type TaskCategory, type TaskIcon, type TaskPeriod, type TaskRecurrence, type TaskDraft } from './task-definition';

export const taskGroupModes = ['reorder', 'choose_one'] as const;
export type TaskGroupMode = typeof taskGroupModes[number];
export type GroupTaskStatus = 'pending' | 'in_progress' | 'awaiting_approval' | 'completed' | 'returned' | 'cancelled';
/** Collective scheduling is independent of the reused task definition's schedule. */
export type TaskGroupDraft = {
  title: string; mode: TaskGroupMode; recurrence: TaskRecurrence; startsOn: string; endsOn: string | null;
  weekdays: number[] | null; scheduledTime: string | null; dayPeriod: TaskPeriod | null;
  childIds: string[]; itemTaskIds: string[];
};
export type TaskGroupTemplateDraft = Pick<TaskDraft,'title'|'description'|'category'|'iconKey'|'durationMinutes'|'points'|'confirmationMode'|'steps'>;
export type TaskGroupTemplate = TaskGroupTemplateDraft & { id: string; groupOnly: boolean };
export type TaskOverlapPreference = { allowOverlap: boolean };
export type TaskGroupDefinition = TaskGroupDraft & { id: string; familyId: string };
export type GroupChoiceItem = {
  id: string; taskId: string; title: string; category: TaskCategory; iconKey: TaskIcon;
  durationMinutes: number | null; position: number; occurrenceId: string | null; status: GroupTaskStatus | null;
};
export type GroupChoice = {
  id: string; title: string; mode: TaskGroupMode; scheduledDate: string;
  scheduledTime: string | null; dayPeriod: TaskPeriod | null;
  selectedItemId: string | null; items: GroupChoiceItem[];
};
export type MyChoices = { localDate: string; timezone: string; groups: GroupChoice[] };
export interface TaskGroupPort {
  listGroupTaskTemplates(input: { familyId: string }): Promise<Result<TaskGroupTemplate[]>>;
  saveGroupTaskTemplate(input: { familyId: string; taskId: string | null; draft: TaskGroupTemplateDraft }): Promise<Result<TaskGroupTemplate>>;
  getMyTaskOverlapPreference(): Promise<Result<TaskOverlapPreference>>;
  setMyTaskOverlapPreference(input: TaskOverlapPreference): Promise<Result<TaskOverlapPreference>>;
  listTaskGroups(input: { familyId: string }): Promise<Result<TaskGroupDefinition[]>>;
  saveTaskGroup(input: { familyId: string; groupId: string | null; draft: TaskGroupDraft }): Promise<Result<TaskGroupDefinition>>;
  archiveTaskGroup(input: { familyId: string; groupId: string }): Promise<Result<null>>;
  getMyChoices(): Promise<Result<MyChoices>>;
  chooseMyGroupItem(input: { groupOccurrenceId: string; itemId: string; expectedSelectedItemId: string | null }): Promise<Result<GroupChoice>>;
  reorderMyGroup(input: { groupOccurrenceId: string; orderedItemIds: string[] }): Promise<Result<GroupChoice>>;
}
const uuid=(value: unknown): value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const object=(value: unknown): value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const oneOf=(value: unknown, allowed: readonly string[])=>typeof value==='string'&&allowed.includes(value);
const whole=(value: unknown,min: number,max=2147483647)=>typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max;
const title=(value: unknown)=>typeof value==='string'&&[...value.trim()].length>=1&&[...value.trim()].length<=120;
const nullableDuration=(value: unknown)=>value===null||whole(value,1);
const distinctIds=(value: unknown,min: number,max: number):value is string[]=>Array.isArray(value)&&value.length>=min&&value.length<=max&&value.every(uuid)&&new Set(value.map(id=>id.toLowerCase())).size===value.length;
const timing=(at:unknown,period:unknown)=>(typeof at==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(at)&&period===null)||(at===null&&oneOf(period,taskPeriods));
export function validTaskGroupTemplateDraft(value:unknown):value is TaskGroupTemplateDraft {
  return object(value)&&title(value.title)&&(value.description===null||typeof value.description==='string'&&[...value.description.trim()].length<=1000)
    &&oneOf(value.category,taskCategories)&&oneOf(value.iconKey,taskIcons)&&nullableDuration(value.durationMinutes)
    &&whole(value.points,0)&&oneOf(value.confirmationMode,taskConfirmations)&&Array.isArray(value.steps)&&value.steps.length<=50
    &&value.steps.every(s=>object(s)&&typeof s.instruction==='string'&&[...s.instruction.trim()].length>=1
      &&[...s.instruction.trim()].length<=500&&nullableDuration(s.durationMinutes));
}
export function validTaskGroupTemplate(value:unknown):value is TaskGroupTemplate {
  return object(value)&&uuid(value.id)&&typeof value.groupOnly==='boolean'&&validTaskGroupTemplateDraft(value);
}
export function validTaskOverlapPreference(value:unknown):value is TaskOverlapPreference {
  return object(value)&&typeof value.allowOverlap==='boolean';
}
export function validTaskGroupDraft(value: unknown): value is TaskGroupDraft {
  if(!object(value)||!title(value.title)||!oneOf(value.mode,taskGroupModes)||!oneOf(value.recurrence,taskRecurrences)
    ||!validLocalDate(value.startsOn)||!(value.endsOn===null||validLocalDate(value.endsOn)&&value.endsOn>=value.startsOn)
    ||!timing(value.scheduledTime,value.dayPeriod)||!distinctIds(value.childIds,1,100))return false;
  if(value.recurrence==='weekly'){
    if(!Array.isArray(value.weekdays)||value.weekdays.length<1||value.weekdays.length>7||value.weekdays.some(day=>!whole(day,1,7))||new Set(value.weekdays).size!==value.weekdays.length)return false;
  }else if(value.weekdays!==null||value.recurrence==='once'&&value.endsOn!==null)return false;
  return value.mode==='choose_one'?distinctIds(value.itemTaskIds,3,3):distinctIds(value.itemTaskIds,2,50);
}
export function validTaskGroupDefinition(value: unknown): value is TaskGroupDefinition {
  return object(value)&&uuid(value.id)&&uuid(value.familyId)&&validTaskGroupDraft(value);
}
const statuses=['pending','in_progress','awaiting_approval','completed','returned','cancelled'] as const;
export function validGroupChoice(value: unknown): value is GroupChoice {
  if(!object(value)||!uuid(value.id)||!title(value.title)||!oneOf(value.mode,taskGroupModes)||!validLocalDate(value.scheduledDate)
     ||!timing(value.scheduledTime,value.dayPeriod)||!(value.selectedItemId===null||uuid(value.selectedItemId))||!Array.isArray(value.items))return false;
  const items=value.items;
  if(items.length<(value.mode==='choose_one'?3:2)||items.length>(value.mode==='choose_one'?3:50))return false;
  if(!items.every((item,index)=>object(item)&&uuid(item.id)&&uuid(item.taskId)&&title(item.title)&&oneOf(item.category,taskCategories)
     &&oneOf(item.iconKey,taskIcons)&&nullableDuration(item.durationMinutes)&&typeof item.position==='number'&&whole(item.position,1)
     &&(value.mode==='reorder'?(index===0||item.position>=items[index-1].position):item.position===index+1)
     &&((item.occurrenceId===null&&item.status===null)||(uuid(item.occurrenceId)&&oneOf(item.status,statuses)))))return false;
  if(new Set(items.map(item=>item.id.toLowerCase())).size!==items.length||new Set(items.map(item=>item.taskId.toLowerCase())).size!==items.length)return false;
  const occurrenceIds=items.filter(item=>item.occurrenceId!==null).map(item=>item.occurrenceId.toLowerCase());
  if(new Set(occurrenceIds).size!==occurrenceIds.length)return false;
  if(value.mode==='reorder'){
    // Historical cancellation is not covered by the SQL active-position UQ.
    // Preserve ordered gaps and allow cancelled positions to collide, but
    // still reject duplicated active positions or unmaterialized reorder items.
    const active=items.filter(item=>item.status!=='cancelled');
    return value.selectedItemId===null&&items.every(item=>item.occurrenceId!==null)
      &&new Set(active.map(item=>item.position)).size===active.length;
  }
  const selected=typeof value.selectedItemId==='string'?value.selectedItemId.toLowerCase():null;
  return (selected===null||items.some(item=>item.id.toLowerCase()===selected))&&
    items.every(item=>item.id.toLowerCase()===selected?item.occurrenceId!==null:
      (item.occurrenceId===null&&item.status===null)||(item.occurrenceId!==null&&item.status==='cancelled'));
}
export function validMyChoices(value:unknown):value is MyChoices {
  return object(value)&&validLocalDate(value.localDate)&&typeof value.timezone==='string'&&value.timezone.length>0
    &&Array.isArray(value.groups)&&value.groups.every(validGroupChoice)&&new Set(value.groups.map(group=>group.id.toLowerCase())).size===value.groups.length;
}
const invalid=<T>():Promise<Result<T>>=>Promise.resolve({ok:false,error:'validation_error'});
export function createTaskGroupUseCases(port:TaskGroupPort):TaskGroupPort {
  return {
    listGroupTaskTemplates:input=>uuid(input.familyId)?port.listGroupTaskTemplates(input):invalid(),
    saveGroupTaskTemplate:input=>uuid(input.familyId)&&(input.taskId===null||uuid(input.taskId))&&validTaskGroupTemplateDraft(input.draft)?port.saveGroupTaskTemplate(input):invalid(),
    getMyTaskOverlapPreference:()=>port.getMyTaskOverlapPreference(),
    setMyTaskOverlapPreference:input=>validTaskOverlapPreference(input)?port.setMyTaskOverlapPreference(input):invalid(),
    listTaskGroups:input=>uuid(input.familyId)?port.listTaskGroups(input):invalid(),
    saveTaskGroup:input=>uuid(input.familyId)&&(input.groupId===null||uuid(input.groupId))&&validTaskGroupDraft(input.draft)?port.saveTaskGroup(input):invalid(),
    archiveTaskGroup:input=>uuid(input.familyId)&&uuid(input.groupId)?port.archiveTaskGroup(input):invalid(),
    getMyChoices:()=>port.getMyChoices(),
    chooseMyGroupItem:input=>uuid(input.groupOccurrenceId)&&uuid(input.itemId)&&(input.expectedSelectedItemId===null||uuid(input.expectedSelectedItemId))?port.chooseMyGroupItem(input):invalid(),
    reorderMyGroup:input=>uuid(input.groupOccurrenceId)&&distinctIds(input.orderedItemIds,2,50)?port.reorderMyGroup(input):invalid(),
  };
}
