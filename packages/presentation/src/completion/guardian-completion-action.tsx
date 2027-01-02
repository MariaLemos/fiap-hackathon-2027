'use client';
import { useEffect,useRef,useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { OccurrenceSummary,AccessError,ChildWeek } from '@hackathon/core';
import { AccessNotice,Button,Card,Heading,RoutineText,FormField,brand } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { accessErrorMessage } from '../family-access-views';
import { routineDateLabel } from '../routine/routine-format';
import type { WeeklyTaskCardRender } from '../routine/task-card';
type Operation='approve'|'complete'|'return';

/** Confirmation uses the authorized occurrence and its captured attempt, never just a stale status. */
export function GuardianCompletionAction({task,familyId,childId,childName,weekStart,renderCard}:{task:OccurrenceSummary;familyId:string;childId:string;childName:string;weekStart?:string;renderCard:WeeklyTaskCardRender}){
 const {state,epoch,taskCompletion,active,routineRead}=useFamilyAccess(),client=useQueryClient();
 const allowed=active&&state.status==='ready'&&state.context.kind==='guardian'&&state.context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===childId));
 const profileId=state.status==='ready'&&state.context.kind==='guardian'?state.context.profile.id:undefined;
 const scopeKey=allowed&&profileId?JSON.stringify([epoch,profileId,familyId,childId,weekStart??'current']):undefined;
 const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;
 const operation=task.status==='awaiting_approval'?'approve':task.status==='pending'||task.status==='in_progress'?'complete':undefined;
 const canReturn=operation==='approve'&&Boolean(task.attemptId&&taskCompletion?.returnTask);
 const [confirm,setConfirm]=useState<Operation>(),[error,setError]=useState<AccessError>(),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('');
 const locked=useRef(false),mounted=useRef(false),openedAttempt=useRef<string|undefined>(undefined);
 const triggerRef=useRef<{focus?:()=>void}|null>(null),returnTriggerRef=useRef<{focus?:()=>void}|null>(null),confirmRef=useRef<{focus?:()=>void}|null>(null),feedbackRef=useRef<{focus?:()=>void}|null>(null);
 const pendingFocus=useRef<'confirm'|'trigger'|'return-trigger'|'feedback'|null>(null);
 const successOrigin=useRef<{origin:Element;scope:string;id:string;attemptId?:string;fromStatus:OccurrenceSummary['status'];status:'completed'|'returned'}|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const applicable=(mode:Operation|undefined)=>mode===operation||mode==='return'&&canReturn;
 useEffect(()=>{if(confirm&&(!applicable(confirm)||openedAttempt.current!==task.attemptId)){setConfirm(undefined);setError(undefined);setFeedback('');}},[operation,canReturn,confirm,task.attemptId]);
 // Only explicit opening, cancel or error moves keyboard focus.
 useEffect(()=>{
  const target=pendingFocus.current;if(!target||busy)return;
  pendingFocus.current=null;
  if(!allowed||!taskCompletion||!operation)return;
  if(target==='feedback'&&confirm==='return')feedbackRef.current?.focus?.();
  else if(target==='confirm'&&applicable(confirm))confirmRef.current?.focus?.();
  else if(target==='trigger'&&confirm===undefined)triggerRef.current?.focus?.();
  else if(target==='return-trigger'&&confirm===undefined)returnTriggerRef.current?.focus?.();
 },[allowed,taskCompletion,operation,canReturn,confirm,busy]);
 // A proven mutation can finish before the query observer commits its new
 // snapshot. Preserve its focus intent across that old-status render, but
 // discard it on any scope/token mismatch or an actual focus move.
 useEffect(()=>{
  if(typeof document==='undefined'||!busy&&!successOrigin.current)return;
  const abandon=(event:FocusEvent)=>{
   const success=successOrigin.current;
   if(success&&event.target!==success.origin&&event.target!==document.body)successOrigin.current=null;
  };
  document.addEventListener('focusin',abandon);
  return()=>document.removeEventListener('focusin',abandon);
 },[busy,task.status,task.attemptId,scopeKey]);
 useEffect(()=>{
  const success=successOrigin.current;
  if(!success)return;
  if(!allowed||scopeRef.current!==success.scope||task.id!==success.id||task.attemptId!==success.attemptId||typeof document==='undefined'){
   successOrigin.current=null;return;
  }
  const focused=document.activeElement;
  if(focused!==success.origin&&focused!==document.body){successOrigin.current=null;return;}
  if(task.status!==success.status&&task.status!==success.fromStatus){successOrigin.current=null;return;}
  if(busy||task.status!==success.status)return;
  successOrigin.current=null;
  document.querySelector<HTMLElement>('[data-testid="routine-task-title-'+task.id+'"]')?.focus();
 },[task.status,task.attemptId,task.id,allowed,busy,scopeKey]);
 const open=(mode:Operation)=>{openedAttempt.current=task.attemptId;pendingFocus.current=mode==='return'?'feedback':'confirm';setError(undefined);setFeedback('');setConfirm(mode);};
 const cancel=()=>{pendingFocus.current=confirm==='return'?'return-trigger':'trigger';setConfirm(undefined);setError(undefined);setFeedback('');};
 const stillCurrent=()=>mounted.current&&scopeKey!==undefined&&scopeRef.current===scopeKey;
 const fail=(reason:AccessError,origin:Element|null)=>{
  if(typeof document==='undefined'||origin&&(document.activeElement===origin||document.activeElement===document.body))
   pendingFocus.current=confirm==='return'?'feedback':'confirm';
  setError(reason);
 };
 const feedbackValid=feedback.trim().length>0&&[...feedback.trim()].length<=500;
 const refresh=()=>Promise.all([client.invalidateQueries({queryKey:['routine-week',epoch]}),client.invalidateQueries({queryKey:['routine-day',epoch]}),
    client.invalidateQueries({queryKey:['points-wallet',epoch]}),client.invalidateQueries({queryKey:['guided-task',epoch]}),
    client.invalidateQueries({queryKey:['task-groups-child',epoch]})]);
 const rememberSuccess=(origin:Element|null,result:{id:string;attemptId?:string;status:'completed'|'returned'})=>{
  if(origin&&scopeKey&&typeof document!=='undefined'&&(document.activeElement===origin||document.activeElement===document.body))successOrigin.current={origin,scope:scopeKey,id:result.id,attemptId:result.attemptId,fromStatus:task.status,status:result.status};
  pendingFocus.current=null;setConfirm(undefined);setFeedback('');setError(undefined);
 };
 // A lost response is not a successful write. Re-read exactly the displayed
 // authorized child/week after cancellation of any older in-flight read.
 // Never repeat the mutation and never infer success from a different attempt.
 const reconcile=async(reason:AccessError,origin:Element|null,expected:'completed'|'returned',feedbackText:string)=>{
  if(!stillCurrent())return;
  if(task.attemptId&&routineRead&&profileId){
   const weekKey=['routine-week',epoch,profileId,familyId,childId,weekStart??'current'] as const;
   try{
    await client.cancelQueries({queryKey:weekKey,exact:true});
    if(!stillCurrent())return;
    const read=await routineRead.getChildWeek({familyId,childId,weekStart});
    if(!stillCurrent())return;
    if(read.ok&&(weekStart===undefined||read.data.weekStart===weekStart)){
     const candidate=read.data.occurrences.find(o=>o.id===task.id);
     if(candidate&&candidate.attemptId===task.attemptId&&candidate.status===expected&&
      (expected!=='returned'||candidate.latestReturn?.feedback===feedbackText)){
      rememberSuccess(origin,{id:candidate.id,attemptId:candidate.attemptId,status:expected});
      client.setQueryData<ChildWeek>(weekKey,read.data);
      await refresh().catch(()=>{});return;
     }
    }
   }catch{/* The result is still unknown; retain the existing error/re-read path. */}
  }
  if(stillCurrent()){fail(reason,origin);await refresh().catch(()=>{});}
 };
 const execute=async()=>{
  if(!allowed||!taskCompletion||!confirm||!applicable(confirm)||openedAttempt.current!==task.attemptId||locked.current||
   confirm==='return'&&(!feedbackValid||!task.attemptId||!taskCompletion.returnTask))return;
  const origin=typeof document!=='undefined'&&document.activeElement?.getAttribute('data-testid')==='guardian-completion-submit-'+task.id?document.activeElement:null;
  successOrigin.current=null;locked.current=true;setBusy(true);setError(undefined);
  const input={occurrenceId:task.id,...(task.attemptId?{attemptId:task.attemptId}:{})};
  const expected=confirm==='return'?'returned':'completed',feedbackText=feedback.trim();
  try{
   const result=confirm==='return'&&task.attemptId&&taskCompletion.returnTask?
    await taskCompletion.returnTask({occurrenceId:task.id,attemptId:task.attemptId,feedback:feedbackText}):
    confirm==='approve'?await taskCompletion.approveTask(input):await taskCompletion.completeForChild(input);
   if(!stillCurrent())return;
   if(!result.ok){
    if(result.error==='unavailable'&&task.attemptId)await reconcile(result.error,origin,expected,feedbackText);
    else{fail(result.error,origin);if(task.attemptId)await refresh().catch(()=>{});}
    return;
   }
   if(result.data.id!==task.id||result.data.status!==expected||task.attemptId&&result.data.attemptId!==task.attemptId){
    await reconcile('unavailable',origin,expected,feedbackText);return;
   }
   rememberSuccess(origin,{id:result.data.id,attemptId:result.data.attemptId,status:expected});await refresh().catch(()=>{});
  }catch{if(stillCurrent())await reconcile('unavailable',origin,expected,feedbackText);}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 };
 if(!allowed||!taskCompletion||!operation)return renderCard();
 const label=operation==='approve'?'Aprovar':'Concluir pela criança';
 const actionLabel=label+' '+task.title+' de '+childName;
 const triggerProps={label:actionLabel,testID:'guardian-completion-'+task.id,focusRef:(node:unknown)=>{triggerRef.current=node as typeof triggerRef.current;},disabled:busy,onPress:()=>open(operation)};
 if(confirm&&applicable(confirm)&&openedAttempt.current===task.attemptId)return renderCard(<Card fill={brand.lavender} padding={8} gap={8} testID={'guardian-completion-confirm-'+task.id}>
  <Heading level={3} size={16}>{confirm==='return'?'Devolver para nova tentativa?':confirm==='approve'?'Confirmar aprovação?':'Confirmar conclusão?'}</Heading>
  <RoutineText size={14}>{task.title} · {childName} · {routineDateLabel(task.scheduledDate)}</RoutineText>
  {confirm==='return'?<>
   <RoutineText size={14}>Explique com carinho o que pode melhorar. As etapas feitas e o histórico serão preservados, sem crédito agora.</RoutineText>
   <FormField label="Orientação para a criança" required disabled={busy} testID={'guardian-return-feedback-'+task.id} field={{value:feedback,onChange:setFeedback,inputRef:node=>{feedbackRef.current=node as typeof feedbackRef.current;},error:[...feedback.trim()].length>500?'Use até 500 caracteres.':undefined}}/>
  </>:<RoutineText size={14}>{confirm==='approve'?'A conclusão será confirmada e os pontos previstos serão creditados.':'Registre a conclusão somente se a atividade foi realmente feita pela criança.'}</RoutineText>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
  <Button variant="primary" compact testID={'guardian-completion-submit-'+task.id} focusRef={node=>{confirmRef.current=node as typeof confirmRef.current;}} disabled={busy||confirm==='return'&&!feedbackValid} onPress={()=>{void execute();}}>{busy?'Confirmando…':confirm==='return'?'Enviar orientação':'Confirmar'}</Button>
  <Button variant="secondary" compact disabled={busy} onPress={cancel}>Cancelar</Button>
 </Card>);
 if(operation==='complete')return renderCard(undefined,<Button variant="icon" compact icon="check" {...triggerProps}/>);
 return renderCard(<>
  <Button variant="secondary" compact {...triggerProps}>{label}</Button>
  {canReturn&&<Button variant="secondary" compact label={'Devolver '+task.title+' de '+childName} testID={'guardian-return-'+task.id} focusRef={node=>{returnTriggerRef.current=node as typeof returnTriggerRef.current;}} disabled={busy} onPress={()=>open('return')}>Devolver para nova tentativa</Button>}
 </>);
}
