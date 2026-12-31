'use client';
import { useEffect,useRef,useState,type ReactNode } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { currentGuidedStep,canonicalOccurrenceId,type GuidedTask,type AccessError } from '@hackathon/core';
import { AccessNotice,Feedback,brand,routineTone,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineFrame,RoutineAction,RoutineIconTile,RoutineStatus,RoutineColumns,GuidedProgress,GuidedStepRow,GuidedTaskHeading } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { useAppNavigation,routes } from './navigation';
import { accessErrorMessage } from './family-access-views';
import { GuidedClock } from './guided-clock';
const statusLabels={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
const help=<RoutineBox fill={routineTone.mint} outlined={false}><RoutineText bold>Precisa de ajuda?</RoutineText><RoutineText size={14} color={brand.muted}>Peça ajuda a um responsável por perto.</RoutineText></RoutineBox>;
function StepList({task}:{task:GuidedTask}){
 const current=currentGuidedStep(task);
 return task.steps.length>0?<RoutineBox padding={16} testID="guided-step-list"><RoutineText size={20} bold heading testID="guided-step-list-heading">Etapas da atividade</RoutineText>
  <RoutineStack gap={0}>{task.steps.map((step,index)=><GuidedStepRow key={step.id} testID={'guided-step-row-'+step.position} first={index===0} last={index===task.steps.length-1}
   icon={<RoutineIconTile testID={'guided-step-icon-'+step.position} name={step.done?'check':step.id===current?.id?task.iconKey:'star'} fill={step.done?routineTone.mint:step.id===current?.id?brand.iconLavender:routineTone.lavender} color={brand.primary}/>}>
   <RoutineText bold testID={'guided-step-title-'+step.position}>{step.position}. {step.instruction}</RoutineText><RoutineText size={14} color={brand.muted} testID={'guided-step-status-'+step.position}>{step.done?'Feita':step.id===current?.id?'Etapa atual':'A seguir'}</RoutineText>
  </GuidedStepRow>)}</RoutineStack>
 </RoutineBox>:null;
}
export function GuidedTaskView({task,logo,focused,busy,error,clock,onStart,onStep,onFocus,onBack}:{task:GuidedTask;logo:ReactNode;focused:boolean;busy:boolean;error?:AccessError;clock?:ReactNode;onStart:()=>void;onStep:(id:string)=>void;onFocus:()=>void;onBack:()=>void}){
 const wide=useRoutineWide(),current=currentGuidedStep(task),canExecute=task.status==='in_progress'&&(Boolean(current)||task.steps.length===0),inFocus=focused&&canExecute;
 // Move keyboard focus only in response to an explicit activation of the
 // disappearing control. On native and on remote state changes do not autofocus.
 const focusTarget=useRef<string|null>(null);
 function toggleFocus(){
  if(typeof document!=='undefined'&&document.activeElement?.getAttribute?.('data-testid')===(inFocus?'guided-focus-exit':'guided-focus-enter')){
   focusTarget.current=inFocus?'guided-focus-enter':'guided-focus-exit';
  }
  onFocus();
 }
 useEffect(()=>{
  const target=focusTarget.current;
  if(!canExecute){focusTarget.current=null;return;}
  if(!target||target!==(inFocus?'guided-focus-exit':'guided-focus-enter'))return;
  focusTarget.current=null;
  if(typeof document!=='undefined'&&typeof document.querySelector==='function'){
   document.querySelector<HTMLButtonElement>('[data-testid="'+target+'"]')?.focus();
  }
 },[inFocus,canExecute]);
 const action=inFocus?<RoutineAction kind="soft" label="Sair do foco" onPress={toggleFocus} testID="guided-focus-exit"/>:<RoutineAction kind="soft" label="Voltar para Meu dia" display="Meu dia" icon="left" onPress={onBack}/>;
 const stepCard=canExecute?<RoutineBox fill={brand.primary} outlined={false} padding={16} testID="guided-active-step">
  <RoutineText size={12} bold color={brand.surface}>{current?'ETAPA '+current.position+' DE '+task.steps.length:'ATIVIDADE'}</RoutineText>
  <RoutineText size={22} bold color={brand.surface}>{current?.instruction??task.title}</RoutineText>
  {!current&&<RoutineText color={brand.surface}>Siga a atividade no seu ritmo.</RoutineText>}
  {current&&<GuidedProgress total={task.steps.length} done={task.steps.filter(s=>s.done).length} current={current.position-1}/>}
 </RoutineBox>:null;
 const stepAction=current&&canExecute?<RoutineAction kind="primary" label="Marcar etapa como feita" testID="guided-step-done" disabled={busy} onPress={()=>onStep(current.id)}/>:null;
 return <RoutineFrame quiet={inFocus} logo={inFocus?<RoutineText heading size={20} bold>Modo foco</RoutineText>:logo} action={action}>
  <GuidedTaskHeading wide={wide} icon={<RoutineIconTile testID="guided-main-icon" name={task.iconKey} fill={brand.honey} size={48}/>}>
   <RoutineText size={wide?28:22} bold heading level={1} testID="guided-main-title">{task.title}</RoutineText><RoutineStatus label={statusLabels[task.status]} kind={task.status}/>
  </GuidedTaskHeading>
  {!inFocus&&task.description&&<RoutineText color={brand.muted}>{task.description}</RoutineText>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
  {task.status==='pending'?<>
   <RoutineBox><RoutineText size={20} bold heading>Vamos começar?</RoutineText><RoutineText>Faça uma etapa de cada vez, no seu ritmo.</RoutineText><RoutineAction kind="primary" label="Começar atividade" testID="guided-start" disabled={busy} onPress={onStart}/></RoutineBox><StepList task={task}/>{help}
  </>:canExecute?<RoutineStack gap={10}>
   {!inFocus&&<RoutineRow wrap testID="guided-mode-toolbar"><RoutineFlex basis={120}><RoutineText size={20} bold heading>Atividade guiada</RoutineText></RoutineFlex><RoutineAction kind="soft" label="Entrar no foco" onPress={toggleFocus} testID="guided-focus-enter"/></RoutineRow>}
   {wide?<RoutineColumns wide><RoutineFlex grow={1.6}>{stepCard}{stepAction}{!inFocus&&<StepList task={task}/>}</RoutineFlex><RoutineFlex>{clock}{help}</RoutineFlex></RoutineColumns>:
    <RoutineStack>{stepCard}{clock}{stepAction}{!inFocus&&<StepList task={task}/>}{help}</RoutineStack>}
  </RoutineStack>:<>
   <RoutineBox><RoutineText size={18} bold heading>{task.status==='in_progress'?'Etapas feitas':'Atividade indisponível para execução'}</RoutineText><RoutineText>{task.status==='in_progress'?'Você fez as etapas. Volte para Meu dia. A atividade ainda está em andamento.':'Consulte o estado da atividade em Meu dia.'}</RoutineText></RoutineBox><StepList task={task}/>
  </>}
 </RoutineFrame>;
}
function GuidedTaskRoute({occurrenceId,profileId,familyId}:{occurrenceId:string;profileId:string;familyId:string}){
 const {guidedTask,timerStore,epoch}=useFamilyAccess(),nav=useAppNavigation(),client=useQueryClient();
 const [focused,setFocused]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState<AccessError>();
 const mounted=useRef(false),locked=useRef(false),cleaned=useRef<string>('');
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
  const done=task.steps.filter(s=>s.done).map(s=>s.id),signature=task.status+':'+done.join(',');
  if(cleaned.current===signature)return;
  cleaned.current=signature;
  const scope={profileId,familyId,occurrenceId};
  if(task.status!=='pending'&&!canExecute)void timerStore.clearOccurrence(scope).catch(()=>{});
  else if(done.length)void timerStore.clearCompletedSteps(scope,done).catch(()=>{});
 },[task,canExecute,timerStore,profileId,familyId,occurrenceId]);
 async function act(stepId?:string){
  if(!guidedTask||!task||locked.current)return;
  if(stepId===undefined?task.status!=='pending':task.status!=='in_progress'||current?.id!==stepId)return;
  locked.current=true;setBusy(true);setError(undefined);
  try{
   await client.cancelQueries({queryKey,exact:true});
   if(!mounted.current)return;
   const r=stepId===undefined?await guidedTask.startMyTask({occurrenceId}):await guidedTask.completeMyTaskStep({occurrenceId,stepId});
   if(!mounted.current)return;
   if(!r.ok){setError(r.error);void query.refetch();return;}
   // Only server-authoritative DTOs enter the cache; no optimistic completion.
   client.setQueryData(queryKey,r.data);
   void client.invalidateQueries({queryKey:['routine-day',epoch]});
   void client.invalidateQueries({queryKey:['routine-week',epoch]});
   void client.invalidateQueries({queryKey,exact:true});
  }catch{if(mounted.current)setError('unavailable');}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 const back=()=>nav.replace(routes.child);
 if(!task)return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineAction kind="soft" label="Voltar para Meu dia" display="Meu dia" icon="left" onPress={back}/>}>
  <RoutineText heading level={1} size={24} bold>Detalhes da atividade</RoutineText>
  <Feedback state={query.isError?'error':'loading'} retry={()=>{void query.refetch();}}/>
 </RoutineFrame>;
 const clockScope={profileId,familyId,occurrenceId,stepId:current?.id??null};
 const clock=canExecute?<GuidedClock key={current?.id??'task'} scope={clockScope} configuredMinutes={current?current.durationMinutes:task.durationMinutes} store={timerStore} disabled={busy}/>:undefined;
 return <GuidedTaskView task={task} logo={nav.compactLogo??nav.logo} focused={focused} busy={busy} error={error} clock={clock} onStart={()=>{void act();}} onStep={id=>{void act(id);}} onFocus={()=>setFocused(value=>!value)} onBack={back}/>;
}
export function GuidedTaskScreen({id}:{id:unknown}){
 const {state,epoch}=useFamilyAccess(),nav=useAppNavigation();
 if(state.status!=='ready'||state.context.kind!=='child')return null;
 const occurrenceId=canonicalOccurrenceId(id);
 if(!occurrenceId)return <RoutineFrame logo={nav.compactLogo??nav.logo}><RoutineText heading level={1} size={24} bold>Detalhes da atividade</RoutineText><RoutineText>Identificador inválido.</RoutineText><Feedback state="error"/><RoutineAction kind="soft" label="Voltar para Meu dia" onPress={()=>nav.replace(routes.child)}/></RoutineFrame>;
 return <GuidedTaskRoute key={epoch+':'+state.context.profile.id+':'+state.context.family.id+':'+occurrenceId} occurrenceId={occurrenceId} profileId={state.context.profile.id} familyId={state.context.family.id}/>;
}
