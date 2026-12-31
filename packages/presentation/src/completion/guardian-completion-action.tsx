'use client';
import { useEffect,useRef,useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { OccurrenceSummary,AccessError } from '@hackathon/core';
import { AccessNotice,Button,Card,Heading,RoutineText,FormField,brand } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { accessErrorMessage } from '../family-access-views';
import { routineDateLabel } from '../routine/routine-format';
type Operation='approve'|'complete'|'return';

/** Confirmation uses the authorized occurrence and its captured attempt, never just a stale status. */
export function GuardianCompletionAction({task,familyId,childId,childName}:{task:OccurrenceSummary;familyId:string;childId:string;childName:string}){
 const {state,epoch,taskCompletion,active}=useFamilyAccess(),client=useQueryClient();
 const allowed=active&&state.status==='ready'&&state.context.kind==='guardian'&&state.context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===childId));
 const operation=task.status==='awaiting_approval'?'approve':task.status==='pending'||task.status==='in_progress'?'complete':undefined;
 const canReturn=operation==='approve'&&Boolean(task.attemptId&&taskCompletion?.returnTask);
 const [confirm,setConfirm]=useState<Operation>(),[error,setError]=useState<AccessError>(),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('');
 const locked=useRef(false),mounted=useRef(false),openedAttempt=useRef<string|undefined>(undefined);
 const triggerRef=useRef<{focus?:()=>void}|null>(null),returnTriggerRef=useRef<{focus?:()=>void}|null>(null),confirmRef=useRef<{focus?:()=>void}|null>(null),feedbackRef=useRef<{focus?:()=>void}|null>(null);
 const pendingFocus=useRef<'confirm'|'trigger'|'return-trigger'|'feedback'|null>(null);
 const successOrigin=useRef<Element|null>(null);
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
 useEffect(()=>{
  const origin=successOrigin.current;
  if(!origin||busy||!['completed','returned'].includes(task.status))return;
  successOrigin.current=null;
  if(!allowed||typeof document==='undefined')return;
  const focused=document.activeElement;
  if(focused===origin||focused===document.body)document.querySelector<HTMLElement>('[data-testid="routine-task-title-'+task.id+'"]')?.focus();
 },[task.status,task.id,allowed,busy]);
 const open=(mode:Operation)=>{openedAttempt.current=task.attemptId;pendingFocus.current=mode==='return'?'feedback':'confirm';setError(undefined);setFeedback('');setConfirm(mode);};
 const cancel=()=>{pendingFocus.current=confirm==='return'?'return-trigger':'trigger';setConfirm(undefined);setError(undefined);setFeedback('');};
 const fail=(reason:AccessError)=>{pendingFocus.current=confirm==='return'?'feedback':'confirm';setError(reason);};
 const feedbackValid=feedback.trim().length>0&&[...feedback.trim()].length<=500;
 const refresh=()=>Promise.all([client.invalidateQueries({queryKey:['routine-week',epoch]}),client.invalidateQueries({queryKey:['routine-day',epoch]}),
    client.invalidateQueries({queryKey:['points-wallet',epoch]}),client.invalidateQueries({queryKey:['guided-task',epoch]}),
    client.invalidateQueries({queryKey:['task-groups-child',epoch]})]);
 const execute=async()=>{
  if(!allowed||!taskCompletion||!confirm||!applicable(confirm)||openedAttempt.current!==task.attemptId||locked.current||
   confirm==='return'&&(!feedbackValid||!task.attemptId||!taskCompletion.returnTask))return;
  const origin=typeof document!=='undefined'&&document.activeElement?.getAttribute('data-testid')==='guardian-completion-submit-'+task.id?document.activeElement:null;
  successOrigin.current=null;locked.current=true;setBusy(true);setError(undefined);
  const input={occurrenceId:task.id,...(task.attemptId?{attemptId:task.attemptId}:{})};
  try{
   const result=confirm==='return'&&task.attemptId&&taskCompletion.returnTask?
    await taskCompletion.returnTask({occurrenceId:task.id,attemptId:task.attemptId,feedback:feedback.trim()}):
    confirm==='approve'?await taskCompletion.approveTask(input):await taskCompletion.completeForChild(input);
   if(!mounted.current)return;
   if(!result.ok){fail(result.error);if(task.attemptId)await refresh();return;}
   const expected=confirm==='return'?'returned':'completed';
   if(result.data.id!==task.id||result.data.status!==expected||task.attemptId&&result.data.attemptId!==task.attemptId){fail('unavailable');await refresh();return;}
   successOrigin.current=origin;setConfirm(undefined);setFeedback('');await refresh();
  }catch{if(mounted.current){fail('unavailable');if(task.attemptId)await refresh().catch(()=>{});}}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 };
 if(!allowed||!taskCompletion||!operation)return null;
 const label=operation==='approve'?'Aprovar':'Concluir pela criança';
 return <>{confirm&&applicable(confirm)&&openedAttempt.current===task.attemptId?<Card fill={brand.lavender} padding={12} gap={8} testID={'guardian-completion-confirm-'+task.id}>
  <Heading level={3} size={16}>{confirm==='return'?'Devolver para nova tentativa?':confirm==='approve'?'Confirmar aprovação?':'Confirmar conclusão?'}</Heading>
  <RoutineText size={14}>{task.title} · {childName} · {routineDateLabel(task.scheduledDate)}</RoutineText>
  {confirm==='return'?<>
   <RoutineText size={14}>Explique com carinho o que pode melhorar. As etapas feitas e o histórico serão preservados, sem crédito agora.</RoutineText>
   <FormField label="Orientação para a criança" required disabled={busy} testID={'guardian-return-feedback-'+task.id} field={{value:feedback,onChange:setFeedback,inputRef:node=>{feedbackRef.current=node as typeof feedbackRef.current;},error:[...feedback.trim()].length>500?'Use até 500 caracteres.':undefined}}/>
  </>:<RoutineText size={14}>{confirm==='approve'?'A conclusão será confirmada e os pontos previstos serão creditados.':'Registre a conclusão somente se a atividade foi realmente feita pela criança.'}</RoutineText>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
  <Button variant="primary" testID={'guardian-completion-submit-'+task.id} focusRef={node=>{confirmRef.current=node as typeof confirmRef.current;}} disabled={busy||confirm==='return'&&!feedbackValid} onPress={()=>{void execute();}}>{busy?'Confirmando…':confirm==='return'?'Enviar orientação':'Confirmar'}</Button>
  <Button variant="secondary" disabled={busy} onPress={cancel}>Cancelar</Button>
 </Card>:<>
  <Button variant="secondary" label={label+' '+task.title+' de '+childName} testID={'guardian-completion-'+task.id} focusRef={node=>{triggerRef.current=node as typeof triggerRef.current;}} disabled={busy} onPress={()=>open(operation)}>{label}</Button>
  {canReturn&&<Button variant="secondary" label={'Devolver '+task.title+' de '+childName} testID={'guardian-return-'+task.id} focusRef={node=>{returnTriggerRef.current=node as typeof returnTriggerRef.current;}} disabled={busy} onPress={()=>open('return')}>Devolver para nova tentativa</Button>}
 </>}
 </>;
}
