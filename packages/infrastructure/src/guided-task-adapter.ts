import { canonicalOccurrenceId,validGuidedTask,type GuidedTaskPort,type GuidedTask,type Result } from '@hackathon/core';
export type GuidedRpcArguments={
 get_my_task:{p_occurrence_id:string};
 start_my_task:{p_occurrence_id:string};
 complete_my_task_step:{p_occurrence_id:string;p_step_id:string};
};
type CallGuidedRpc=<Name extends keyof GuidedRpcArguments,T>(name:Name,args:GuidedRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
export function createGuidedRpcPort(call:CallGuidedRpc):GuidedTaskPort{
 const invalid=()=>Promise.resolve({ok:false,error:'validation_error'} as const);
 return {
  getMyTask:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId);return occurrenceId?call('get_my_task',{p_occurrence_id:occurrenceId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===occurrenceId):invalid();},
  startMyTask:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId);return occurrenceId?call('start_my_task',{p_occurrence_id:occurrenceId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===occurrenceId&&o.status==='in_progress'):invalid();},
  completeMyTaskStep:input=>{const occurrenceId=canonicalOccurrenceId(input.occurrenceId),stepId=canonicalOccurrenceId(input.stepId);return occurrenceId&&stepId?call('complete_my_task_step',{p_occurrence_id:occurrenceId,p_step_id:stepId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===occurrenceId&&o.status==='in_progress'&&o.steps.some(s=>s.id===stepId&&s.done)):invalid();}
 };
}
