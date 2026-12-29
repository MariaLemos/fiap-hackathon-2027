import { validGuidedTask,type GuidedTaskPort,type GuidedTask,type Result } from '@hackathon/core';
export type GuidedRpcArguments={
 get_my_task:{p_occurrence_id:string};
 start_my_task:{p_occurrence_id:string};
 complete_my_task_step:{p_occurrence_id:string;p_step_id:string};
};
type CallGuidedRpc=<Name extends keyof GuidedRpcArguments,T>(name:Name,args:GuidedRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
export function createGuidedRpcPort(call:CallGuidedRpc):GuidedTaskPort{
 return {getMyTask:input=>call('get_my_task',{p_occurrence_id:input.occurrenceId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===input.occurrenceId),
  startMyTask:input=>call('start_my_task',{p_occurrence_id:input.occurrenceId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===input.occurrenceId&&o.status==='in_progress'),
  completeMyTaskStep:input=>call('complete_my_task_step',{p_occurrence_id:input.occurrenceId,p_step_id:input.stepId},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===input.occurrenceId&&o.status==='in_progress'&&o.steps.some(s=>s.id===input.stepId&&s.done))};
}
