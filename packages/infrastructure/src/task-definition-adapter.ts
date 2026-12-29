import { validTaskDefinition, type TaskDefinition, type TaskDefinitionPort, type TaskDraft, type Result } from '@hackathon/core';
export type TaskRpcArguments = {
  list_task_definitions: { p_family_id: string; p_child_id: string | null };
  save_task_definition: { p_family_id: string; p_task_id: string | null; p_input: TaskDraft };
  archive_task_definition: { p_family_id: string; p_task_id: string };
  refresh_task_occurrences: { p_family_id: string };
};
type CallTaskRpc = <Name extends keyof TaskRpcArguments,T>(name: Name,args: TaskRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
const definitions=(o:unknown):o is TaskDefinition[]=>Array.isArray(o)&&o.every(validTaskDefinition);
const nothing=(o:unknown):o is null=>o===null;
const count=(o:unknown):o is number=>typeof o==='number'&&Number.isSafeInteger(o)&&o>=0;
export function createTaskRpcPort(call:CallTaskRpc):TaskDefinitionPort {
  return {
    listTaskDefinitions: input=>call('list_task_definitions',{p_family_id:input.familyId,p_child_id:input.childId??null},definitions),
    saveTaskDefinition: input=>call('save_task_definition',{p_family_id:input.familyId,p_task_id:input.taskId,p_input:input.draft},validTaskDefinition),
    archiveTaskDefinition: input=>call('archive_task_definition',{p_family_id:input.familyId,p_task_id:input.taskId},nothing),
    refreshTaskOccurrences: input=>call('refresh_task_occurrences',{p_family_id:input.familyId},count),
  };
}
