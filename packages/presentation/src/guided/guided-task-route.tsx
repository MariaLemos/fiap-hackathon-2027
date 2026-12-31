'use client';
import { useEffect,useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { currentGuidedStep,type AccessError } from '@hackathon/core';
import { Feedback,RoutineFrame,RoutineAction,RoutineText } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { GuidedClock } from '../guided-clock';
import { GuidedTaskView } from './guided-task-view';
export function GuidedTaskRoute({occurrenceId,profileId,familyId}:{occurrenceId:string;profileId:string;familyId:string}){
 const {guidedTask,taskCompletion,timerStore,epoch}=useFamilyAccess(),nav=useAppNavigation(),client=useQueryClient();
 const [focused,setFocused]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<AccessError>();
 const mounted=useRef(false),locked=useRef(false),cleaned=useRef<string>('');
 const successOrigin=useRef<Element|null>(null),successTarget=useRef('guided-completion-heading');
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
  const origin=successOrigin.current;
  if(!origin||busy||!task)return;
  if(successTarget.current==='guided-completion-heading'&&!['completed','awaiting_approval'].includes(task.status))return;
  if(successTarget.current==='guided-completion-ready-heading'&&task.status!=='in_progress')return;
  successOrigin.current=null;
  if(typeof document==='undefined')return;
  const active=document.activeElement;
  if(active===origin||active===document.body)
   document.querySelector<HTMLElement>('[data-testid="'+successTarget.current+'"]')?.focus();
 },[task,busy]);
 async function act(stepId?:string,submit=false,resume=false){
  if(!guidedTask||!task||locked.current)return;
  if(resume?(!taskCompletion?.resumeMyTask||!task.attemptId||task.status!=='returned'):submit?(!taskCompletion||task.status!=='in_progress'||Boolean(current)):stepId===undefined?task.status!=='pending':task.status!=='in_progress'||current?.id!==stepId)return;
  const origin=(submit||resume)&&typeof document!=='undefined'&&document.activeElement?.getAttribute('data-testid')===(resume?'guided-resume':'guided-submit')?document.activeElement:null;
  successOrigin.current=null;
  locked.current=true;setBusy(true);setError(undefined);
  try{
   await client.cancelQueries({queryKey,exact:true});
   if(!mounted.current)return;
   const input={occurrenceId,...(task.attemptId?{attemptId:task.attemptId}:{})};
   const r=resume&&taskCompletion?.resumeMyTask&&task.attemptId?await taskCompletion.resumeMyTask({occurrenceId,attemptId:task.attemptId}):submit&&taskCompletion?await taskCompletion.submitMyTask(input):stepId===undefined?await guidedTask.startMyTask({occurrenceId}):await guidedTask.completeMyTaskStep({occurrenceId,stepId});
   if(!mounted.current)return;
   if(!r.ok){setError(r.error);await query.refetch();return;}
   if(submit&&(r.data.id!==occurrenceId||!['awaiting_approval','completed'].includes(r.data.status)||task.attemptId&&r.data.attemptId!==task.attemptId)){setError('unavailable');await query.refetch();return;}
   if(resume&&(r.data.id!==occurrenceId||r.data.status!=='in_progress'||!r.data.attemptId||r.data.attemptId===task.attemptId||task.attemptNumber!==undefined&&r.data.attemptNumber!==task.attemptNumber+1||r.data.steps.length!==task.steps.length||r.data.steps.some((step,index)=>step.id!==task.steps[index]?.id||step.done!==task.steps[index]?.done))){setError('unavailable');await query.refetch();return;}
   // Only server-authoritative DTOs enter the cache; no optimistic completion.
   if(submit||resume){successOrigin.current=origin;successTarget.current=resume?'guided-completion-ready-heading':'guided-completion-heading';}
   client.setQueryData(queryKey,r.data);
   void client.invalidateQueries({queryKey:['routine-day',epoch]});
   void client.invalidateQueries({queryKey:['routine-week',epoch]});
   if(submit)void client.invalidateQueries({queryKey:['points-wallet',epoch]});
   void client.invalidateQueries({queryKey:['task-groups-child',epoch,profileId,familyId]});
   void client.invalidateQueries({queryKey,exact:true});
  }catch{if(mounted.current){setError('unavailable');if(submit||resume)await query.refetch();}}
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
