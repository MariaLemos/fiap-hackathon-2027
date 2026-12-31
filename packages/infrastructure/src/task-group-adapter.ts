import { validTaskGroupDefinition, validTaskGroupTemplate, validTaskOverlapPreference, validMyChoices, validGroupChoice,
 type GroupChoice, type TaskGroupDefinition, type TaskGroupTemplate, type TaskGroupDraft, type TaskGroupTemplateDraft, type TaskGroupPort, type Result } from '@hackathon/core';
export type TaskGroupRpcArguments = {
  list_group_task_templates: { p_family_id: string };
  save_group_task_template: { p_family_id: string; p_task_id: string | null; p_input: TaskGroupTemplateDraft };
  get_my_task_overlap_preference: Record<string,never>;
  set_my_task_overlap_preference: { p_allow_overlap: boolean };
  list_task_groups: { p_family_id: string };
  save_task_group: { p_family_id: string; p_group_id: string | null; p_input: TaskGroupDraft };
  archive_task_group: { p_family_id: string; p_group_id: string };
  get_my_choices: Record<string,never>;
  choose_my_group_item: { p_group_occurrence_id: string; p_item_id: string; p_expected_selected_item_id: string | null };
  reorder_my_group: { p_group_occurrence_id: string; p_ordered_item_ids: string[] };
};
type CallGroupRpc = <Name extends keyof TaskGroupRpcArguments,T>(name:Name,args:TaskGroupRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
// UUIDs have a single logical identity even if an input uses uppercase.
const sameId=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();
const unique=(values:readonly {id:string}[])=>new Set(values.map(v=>v.id.toLowerCase())).size===values.length;
const definitions=(familyId:string)=>(o:unknown):o is TaskGroupDefinition[]=>Array.isArray(o)&&o.every(v=>validTaskGroupDefinition(v)&&sameId(v.familyId,familyId))&&unique(o);
const templates=(o:unknown):o is TaskGroupTemplate[]=>Array.isArray(o)&&o.every(validTaskGroupTemplate)&&unique(o);
const definition=(familyId:string,groupId:string|null)=>(o:unknown):o is TaskGroupDefinition=>validTaskGroupDefinition(o)&&sameId(o.familyId,familyId)&&(groupId===null||sameId(o.id,groupId));
const template=(taskId:string|null)=>(o:unknown):o is TaskGroupTemplate=>validTaskGroupTemplate(o)&&(taskId===null||sameId(o.id,taskId));
const choice=(groupId:string,itemId:string)=>(o:unknown):o is GroupChoice=>validGroupChoice(o)&&sameId(o.id,groupId)&&o.mode==='choose_one'&&o.selectedItemId!==null&&sameId(o.selectedItemId,itemId);
const reordered=(groupId:string,orderedIds:readonly string[])=>(o:unknown):o is GroupChoice=>{
 if(!validGroupChoice(o)||!sameId(o.id,groupId)||o.mode!=='reorder')return false;
 // Some pending rows can be frozen by historical execution provenance not
 // present in this DTO; check the requested movable subset only.
 const expected=new Set(orderedIds.map(id=>id.toLowerCase()));
 const moved=o.items.filter(item=>expected.has(item.id.toLowerCase()));
 return moved.length===orderedIds.length&&moved.every((item,i)=>item.status==='pending'&&sameId(item.id,orderedIds[i]));
};
const nothing=(o:unknown):o is null=>o===null;
export function createTaskGroupRpcPort(call:CallGroupRpc):TaskGroupPort {
  return {
    listGroupTaskTemplates:input=>call('list_group_task_templates',{p_family_id:input.familyId},templates),
    saveGroupTaskTemplate:input=>call('save_group_task_template',{p_family_id:input.familyId,p_task_id:input.taskId,p_input:input.draft},template(input.taskId)),
    getMyTaskOverlapPreference:()=>call('get_my_task_overlap_preference',{},validTaskOverlapPreference),
    setMyTaskOverlapPreference:input=>call('set_my_task_overlap_preference',{p_allow_overlap:input.allowOverlap},(o:unknown):o is {allowOverlap:boolean}=>validTaskOverlapPreference(o)&&o.allowOverlap===input.allowOverlap),
    listTaskGroups:input=>call('list_task_groups',{p_family_id:input.familyId},definitions(input.familyId)),
    saveTaskGroup:input=>call('save_task_group',{p_family_id:input.familyId,p_group_id:input.groupId,p_input:input.draft},definition(input.familyId,input.groupId)),
    archiveTaskGroup:input=>call('archive_task_group',{p_family_id:input.familyId,p_group_id:input.groupId},nothing),
    getMyChoices:()=>call('get_my_choices',{},validMyChoices),
    chooseMyGroupItem:input=>call('choose_my_group_item',{p_group_occurrence_id:input.groupOccurrenceId,p_item_id:input.itemId,p_expected_selected_item_id:input.expectedSelectedItemId},choice(input.groupOccurrenceId,input.itemId)),
    reorderMyGroup:input=>call('reorder_my_group',{p_group_occurrence_id:input.groupOccurrenceId,p_ordered_item_ids:input.orderedItemIds},reordered(input.groupOccurrenceId,input.orderedItemIds)),
  };
}
