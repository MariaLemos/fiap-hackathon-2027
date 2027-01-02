import { canonicalOccurrenceId, validGuidedTask, validPointsWallet, validPointsHistory,
 type TaskCompletionInput,type TaskAttemptInput,type GuidedTask, type PointsWallet, type PointsHistory, type Result, type TaskCompletionPort } from '@hackathon/core';
export type TaskCompletionRpcArguments = {
 submit_my_task: {p_occurrence_id:string};
 approve_task: {p_occurrence_id:string};
 complete_for_child: {p_occurrence_id:string};
 submit_my_task_attempt:{p_occurrence_id:string;p_attempt_id:string};
 approve_task_attempt:{p_occurrence_id:string;p_attempt_id:string};
 complete_for_child_attempt:{p_occurrence_id:string;p_attempt_id:string};
 return_task_attempt:{p_occurrence_id:string;p_attempt_id:string;p_feedback:string};
 resume_my_task_attempt:{p_occurrence_id:string;p_attempt_id:string};
 get_points_wallet: {p_child_id:string|null};
 get_points_movements: {p_child_id:string|null;p_limit:number;p_before_created_at:string|null;p_before_id:string|null};
};
type CallCompletionRpc=<Name extends keyof TaskCompletionRpcArguments,T>(name:Name,args:TaskCompletionRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
const invalid=<T>():Promise<Result<T>>=>Promise.resolve({ok:false,error:'validation_error'});
const completionResult=(id:string,submit:boolean)=>(o:unknown):o is GuidedTask=>
 validGuidedTask(o)&&canonicalOccurrenceId(o.id)===id&&o.steps.every(s=>s.done)&&
 (o.status==='completed'||(submit&&o.status==='awaiting_approval'));
const walletResult=(childId:string|null)=>(o:unknown):o is PointsWallet=>
 validPointsWallet(o)&&(childId===null||canonicalOccurrenceId(o.childId)===childId);
const historyResult=(childId:string|null,limit:number)=>(o:unknown):o is PointsHistory=>
 validPointsHistory(o)&&(childId===null||canonicalOccurrenceId(o.childId)===childId)&&o.entries.length<=limit;
export function createTaskCompletionRpcPort(call:CallCompletionRpc):TaskCompletionPort{
 function complete(name:'submit_my_task'|'approve_task'|'complete_for_child',input:TaskCompletionInput):Promise<Result<GuidedTask>>{
  const id=canonicalOccurrenceId(input.occurrenceId),attemptId=canonicalOccurrenceId(input.attemptId);
  if(!id||input.attemptId!==undefined&&!attemptId)return invalid();
  if(!attemptId)return call(name,{p_occurrence_id:id},completionResult(id,name==='submit_my_task'));
  return call((name+'_attempt') as 'submit_my_task_attempt'|'approve_task_attempt'|'complete_for_child_attempt',{p_occurrence_id:id,p_attempt_id:attemptId},(o:unknown):o is GuidedTask=>completionResult(id,name==='submit_my_task')(o)&&o.attemptId===attemptId);
 }
 const argsFor=(input:TaskAttemptInput)=>{const id=canonicalOccurrenceId(input.occurrenceId),attemptId=canonicalOccurrenceId(input.attemptId);return id&&attemptId?{p_occurrence_id:id,p_attempt_id:attemptId}:undefined;};
 return {
  submitMyTask:input=>complete('submit_my_task',input),
  approveTask:input=>complete('approve_task',input),
  completeForChild:input=>complete('complete_for_child',input),
  returnTask:input=>{const args=argsFor(input),feedback=typeof input.feedback==='string'?input.feedback.trim():'';return args&&feedback&&[...feedback].length<=500?call('return_task_attempt',{...args,p_feedback:feedback},(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===args.p_occurrence_id&&o.attemptId===args.p_attempt_id&&o.status==='returned'&&o.latestReturn?.feedback===feedback):invalid();},
  resumeMyTask:input=>{const args=argsFor(input);return args?call('resume_my_task_attempt',args,(o:unknown):o is GuidedTask=>validGuidedTask(o)&&o.id===args.p_occurrence_id&&o.attemptId!==args.p_attempt_id&&Boolean(o.attemptId)&&o.status==='in_progress'&&Boolean(o.latestReturn)):invalid();},
  getPointsWallet:input=>{
   const childId=input.childId===undefined?null:canonicalOccurrenceId(input.childId);
   return childId!==undefined?call('get_points_wallet',{p_child_id:childId},walletResult(childId)):invalid();
  },
  getPointsHistory:input=>{
   const childId=input.childId===undefined?null:canonicalOccurrenceId(input.childId);
   const limit=input.limit??50;
   if(childId===undefined||!Number.isInteger(limit)||limit<1||limit>100)return invalid();
   return call('get_points_movements',{p_child_id:childId,p_limit:limit,p_before_created_at:input.before?.createdAt??null,
    p_before_id:input.before?.id??null},historyResult(childId,limit));
  }
 };
}
