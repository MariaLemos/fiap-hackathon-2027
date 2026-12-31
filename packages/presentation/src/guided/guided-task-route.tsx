'use client';
import { useEffect,useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { currentGuidedStep,type AccessError,type GuidedTask } from '@hackathon/core';
import { Feedback,RoutineFrame,RoutineAction,RoutineText } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { GuidedClock } from '../guided-clock';
import { GuidedTaskView } from './guided-task-view';
export function GuidedTaskRoute({occurrenceId,profileId,familyId}:{occurrenceId:string;profileId:string;familyId:string}){
 const {guidedTask,taskCompletion,timerStore,epoch}=useFamilyAccess(),nav=useAppNavigation(),client=useQueryClient();
 const [focused,setFocused]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<AccessError>();
 const mounted=useRef(false),locked=useRef(false),cleaned=useRef<string>('');
 const scopeKey=JSON.stringify([epoch,profileId,familyId,occurrenceId]);
 const scopeRef=useRef(scopeKey);scopeRef.current=scopeKey;
 const successOrigin=useRef<{origin:Element;scope:string;id:string;attemptId?:string;target:'guided-completion-heading'|'guided-completion-ready-heading'}|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const queryKey=['guided-task',epoch,profileId,familyId,occurrenceId] as const;
 const query=useQuery({queryKey,queryFn:async()=>{
  if(!guidedTask)throw Error('unavailable');const r=await guidedTask.getMyTask({occurrenceId});if(!r.ok)throw Error(r.error);return r.data;
 },gcTime:0,refetchInterval:5000,refetchIntervalInBackground:false});
 const task=query.isError?undefined:query.data,current=task?currentGuidedStep(task):undefined;
 const canExecute=task?.status==='in_progress'&&(Boolean(current)||task.steps.length===0);
 useEffect(()=>{
  if(!canExecute)setFocused(false);
  if(!task||!timerStore)return;
  const done=task.steps.filter(s=>s.done).map(s=>s.id),signature=(task.attemptId??'legacy')+':'+task.status+':'+done.join(',');
  if(cleaned.current===signature)return;
  cleaned.current=signature;
  const scope={profileId,familyId,occurrenceId};
  if(task.status!=='pending'&&!canExecute)void timerStore.clearOccurrence(scope).catch(()=>{});
  else if(done.length)void timerStore.clearCompletedSteps(scope,done).catch(()=>{});
 },[task,canExecute,timerStore,profileId,familyId,occurrenceId]);
 // This route persists across the removal of the submitted control. Do not
 // autofocus on load, another device's update, or after focus moved elsewhere.
 useEffect(()=>{
  const success=successOrigin.current;
  if(!success||busy)return;
  successOrigin.current=null;
  if(!task||scopeRef.current!==success.scope||task.id!==success.id||task.attemptId!==success.attemptId||typeof document==='undefined')return;
  if(success.target==='guided-completion-heading'&&!['completed','awaiting_approval'].includes(task.status))return;
  if(success.target==='guided-completion-ready-heading'&&task.status!=='in_progress')return;
  const active=document.activeElement;
  if(active===success.origin||active===document.body)
   document.querySelector<HTMLElement>('[data-testid="'+success.target+'"]')?.focus();
 },[task,busy,scopeKey]);
 const stillCurrent=()=>mounted.current&&scopeRef.current===scopeKey;
 const invalidateRelated=(submit:boolean)=>{
  void client.invalidateQueries({queryKey:['routine-day',epoch]});
  void client.invalidateQueries({queryKey:['routine-week',epoch]});
  if(submit)void client.invalidateQueries({queryKey:['points-wallet',epoch]});
  void client.invalidateQueries({queryKey:['task-groups-child',epoch,profileId,familyId]});
 };
 const matchesSubmission=(before:GuidedTask,result:GuidedTask)=>result.id===occurrenceId&&
  ['awaiting_approval','completed'].includes(result.status)&&(!before.attemptId||result.attemptId===before.attemptId);
 const matchesResume=(before:GuidedTask,result:GuidedTask)=>result.id===occurrenceId&&result.status==='in_progress'&&
  Boolean(result.attemptId)&&result.attemptId!==before.attemptId&&
  (before.attemptNumber===undefined||result.attemptNumber===before.attemptNumber+1)&&
  result.steps.length===before.steps.length&&result.steps.every((step,index)=>step.id===before.steps[index]?.id&&step.done===before.steps[index]?.done);
 const rememberSuccess=(origin:Element|null,result:GuidedTask,resume:boolean)=>{
  if(origin&&typeof document!=='undefined'&&(document.activeElement===origin||document.activeElement===document.body))successOrigin.current={origin,scope:scopeKey,id:result.id,attemptId:result.attemptId,
   target:resume?'guided-completion-ready-heading':'guided-completion-heading'};
  setError(undefined);
 };
 // A fresh read, not an old query cache or a repeated mutation, may establish
 // a committed transition after an ambiguous response. Legacy absence cannot
 // prove an exact attempt; keep its existing explicit-error behavior.
 const recover=async(before:GuidedTask,origin:Element|null,reason:AccessError,submit:boolean,resume:boolean)=>{
  if(!stillCurrent())return;
  try{
   await client.cancelQueries({queryKey,exact:true});
   if(!stillCurrent())return;
   const read=await query.refetch();
   if(!stillCurrent())return;
   if(reason==='unavailable'&&before.attemptId&&read.isSuccess&&read.data&&
    (submit?matchesSubmission(before,read.data):resume&&before.attemptNumber!==undefined&&matchesResume(before,read.data))){
    rememberSuccess(origin,read.data,resume);invalidateRelated(submit);return;
   }
  }catch{/* No authoritative transition was observed. */}
  if(stillCurrent())setError(reason);
 };
 async function act(stepId?:string,submit=false,resume=false){
  if(!guidedTask||!task||locked.current)return;
  if(resume?(!taskCompletion?.resumeMyTask||!task.attemptId||task.status!=='returned'):submit?(!taskCompletion||task.status!=='in_progress'||Boolean(current)):stepId===undefined?task.status!=='pending':task.status!=='in_progress'||current?.id!==stepId)return;
  const origin=(submit||resume)&&typeof document!=='undefined'&&document.activeElement?.getAttribute('data-testid')===(resume?'guided-resume':'guided-submit')?document.activeElement:null;
  successOrigin.current=null;
  locked.current=true;setBusy(true);setError(undefined);
  try{
   await client.cancelQueries({queryKey,exact:true});
   if(!stillCurrent())return;
   const input={occurrenceId,...(task.attemptId?{attemptId:task.attemptId}:{})};
   const r=resume&&taskCompletion?.resumeMyTask&&task.attemptId?await taskCompletion.resumeMyTask({occurrenceId,attemptId:task.attemptId}):submit&&taskCompletion?await taskCompletion.submitMyTask(input):stepId===undefined?await guidedTask.startMyTask({occurrenceId}):await guidedTask.completeMyTaskStep({occurrenceId,stepId});
   if(!stillCurrent())return;
   if(!r.ok){
    if(submit||resume)await recover(task,origin,r.error,submit,resume);
    else{setError(r.error);await query.refetch();}
    return;
   }
   if(submit&&!matchesSubmission(task,r.data)||resume&&!matchesResume(task,r.data)){
    await recover(task,origin,'unavailable',submit,resume);return;
   }
   // Only server-authoritative DTOs enter the cache; no optimistic completion.
   if(submit||resume)rememberSuccess(origin,r.data,resume);
   client.setQueryData(queryKey,r.data);
   invalidateRelated(submit);
   void client.invalidateQueries({queryKey,exact:true});
  }catch{if(stillCurrent()){if(submit||resume)await recover(task,origin,'unavailable',submit,resume);else setError('unavailable');}}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 const back=()=>nav.replace(routes.child);
 if(!task)return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineAction kind="soft" label="Voltar para Meu dia" display="Meu dia" icon="left" onPress={back}/>}>
  <RoutineText heading level={1} size={24} bold>Detalhes da atividade</RoutineText>
  <Feedback state={query.isError?'error':'loading'} retry={()=>{void query.refetch();}}/>
 </RoutineFrame>;
 const clockScope={profileId,familyId,occurrenceId,stepId:current?.id??null};
 const clock=canExecute?<GuidedClock key={current?.id??'task'} scope={clockScope} configuredMinutes={current?current.durationMinutes:task.durationMinutes} store={timerStore} disabled={busy}/>:undefined;
 return <GuidedTaskView task={task} logo={nav.compactLogo??nav.logo} focused={focused} busy={busy} error={error} clock={clock} onStart={()=>{void act();}} onStep={id=>{void act(id);}} onFocus={()=>setFocused(value=>!value)} onBack={back} onSubmit={taskCompletion?()=>{void act(undefined,true);}:undefined} onResume={taskCompletion?.resumeMyTask&&task.attemptId?()=>{void act(undefined,false,true);}:undefined}/>;
}
