import type { Result } from './family-access';
import { canonicalOccurrenceId, validOccurrenceId, type GuidedTask } from './guided-task';
export type PointsWallet = { childId: string; balance: string };
type PointsEntryBase = { id: string; amount: string; actorId: string; createdAt: string; title: string };
/** A missing credit kind remains valid for an older server. A debit always has an explicit kind and redemption origin. */
export type PointsEntry = PointsEntryBase & (
 { kind?: 'credit'; occurrenceId: string; redemptionId?: never } |
 { kind: 'debit'; redemptionId: string; occurrenceId?: never }
);
export type PointsHistory = { childId: string; entries: PointsEntry[] };
export type HistoryCursor = { createdAt: string; id: string };
export type WalletInput = { childId?: string };
export type HistoryInput = WalletInput & { limit?: number; before?: HistoryCursor };
export type TaskCompletionInput={occurrenceId:string;attemptId?:string};
export type TaskAttemptInput={occurrenceId:string;attemptId:string};
export type TaskReturnInput=TaskAttemptInput&{feedback:string};
export interface TaskCompletionPort {
 submitMyTask(input: TaskCompletionInput): Promise<Result<GuidedTask>>;
 approveTask(input: TaskCompletionInput): Promise<Result<GuidedTask>>;
 completeForChild(input: TaskCompletionInput): Promise<Result<GuidedTask>>;
 returnTask?(input:TaskReturnInput):Promise<Result<GuidedTask>>;
 resumeMyTask?(input:TaskAttemptInput):Promise<Result<GuidedTask>>;
 getPointsWallet(input: WalletInput): Promise<Result<PointsWallet>>;
 getPointsHistory(input: HistoryInput): Promise<Result<PointsHistory>>;
}
const object=(o:unknown):o is Record<string,unknown>=>typeof o==='object'&&o!==null&&!Array.isArray(o);
const decimal=(o:unknown,zero:boolean):o is string=>typeof o==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(o)&&(zero||o!=='0')&&BigInt(o)<=9223372036854775807n;
const timestamp=(o:unknown):o is string=>typeof o==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(o)&&Number.isFinite(Date.parse(o));
export function validPointsWallet(o:unknown):o is PointsWallet{
 return object(o)&&validOccurrenceId(o.childId)&&decimal(o.balance,true);
}
function validEntry(o:unknown):o is PointsEntry{
 if(!object(o)||!validOccurrenceId(o.id)||!validOccurrenceId(o.actorId)||!timestamp(o.createdAt)||typeof o.title!=='string'||!o.title.trim())return false;
 if(o.kind==='debit')return typeof o.amount==='string'&&o.amount.startsWith('-')&&decimal(o.amount.slice(1),false)&&validOccurrenceId(o.redemptionId)&&o.occurrenceId===undefined;
 return (o.kind===undefined||o.kind==='credit')&&decimal(o.amount,false)&&validOccurrenceId(o.occurrenceId)&&o.redemptionId===undefined;
}
export function validPointsHistory(o:unknown):o is PointsHistory{
 return object(o)&&validOccurrenceId(o.childId)&&Array.isArray(o.entries)&&o.entries.length<=100&&o.entries.every(validEntry)&&new Set(o.entries.map(e=>e.id.toLowerCase())).size===o.entries.length;
}
export function createTaskCompletionUseCases(port: TaskCompletionPort):TaskCompletionPort {
 const invalid=<T>():Promise<Result<T>>=>Promise.resolve({ok:false,error:'validation_error'});
 const run=(input:TaskCompletionInput,action:(v:TaskCompletionInput)=>Promise<Result<GuidedTask>>)=>{
   const occurrenceId=canonicalOccurrenceId(input.occurrenceId),attemptId=canonicalOccurrenceId(input.attemptId);
   return occurrenceId&&(input.attemptId===undefined||attemptId)?action({occurrenceId,...(attemptId?{attemptId}:{})}):invalid<GuidedTask>();
 };
 const attempt=(input:TaskAttemptInput):TaskAttemptInput|undefined=>{
  const occurrenceId=canonicalOccurrenceId(input.occurrenceId),attemptId=canonicalOccurrenceId(input.attemptId);
  return occurrenceId&&attemptId?{occurrenceId,attemptId}:undefined;
 };
 return {
  submitMyTask:input=>run(input,v=>port.submitMyTask(v)),
  approveTask:input=>run(input,v=>port.approveTask(v)),
  completeForChild:input=>run(input,v=>port.completeForChild(v)),
  returnTask:port.returnTask?input=>{const v=attempt(input),feedback=typeof input.feedback==='string'?input.feedback.trim():'';return v&&feedback&&[...feedback].length<=500?port.returnTask!({...v,feedback}):invalid();}:undefined,
  resumeMyTask:port.resumeMyTask?input=>{const v=attempt(input);return v?port.resumeMyTask!(v):invalid();}:undefined,
  getPointsWallet:input=>input.childId===undefined?port.getPointsWallet({}):
    validOccurrenceId(input.childId)?port.getPointsWallet({childId:input.childId.toLowerCase()}):invalid(),
  getPointsHistory:input=>{
    if(input.childId!==undefined&&!validOccurrenceId(input.childId))return invalid();
    if(input.limit!==undefined&&(!Number.isInteger(input.limit)||input.limit<1||input.limit>100))return invalid();
    if(input.before!==undefined&&(!object(input.before)||!timestamp(input.before.createdAt)||!validOccurrenceId(input.before.id)))return invalid();
    return port.getPointsHistory({...(input.childId===undefined?{}:{childId:input.childId.toLowerCase()}),
     ...(input.limit===undefined?{}:{limit:input.limit}),...(input.before===undefined?{}:{before:{createdAt:input.before.createdAt,id:input.before.id.toLowerCase()}})});
  }
 };
}
