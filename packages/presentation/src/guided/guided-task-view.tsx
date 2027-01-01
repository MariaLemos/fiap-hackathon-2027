'use client';
import { useEffect,useRef,type ReactNode } from 'react';
import { currentGuidedStep,type GuidedTask,type AccessError } from '@hackathon/core';
import { AccessNotice,brand,routineTone,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineFrame,RoutineAction,RoutineIconTile,RoutineStatus,RoutineColumns,GuidedProgress,GuidedTaskHeading } from '@hackathon/ui';
import { accessErrorMessage } from '../family-access-views';
import { StepList } from './step-list';
import { ReturnFeedbackLabel } from '../completion/return-feedback-label';
import { CompletionFeedback } from '../completion/completion-feedback';
const statusLabels={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
const help=<RoutineBox fill={routineTone.mint} outlined={false}><RoutineText bold>Precisa de ajuda?</RoutineText><RoutineText size={14} color={brand.muted}>Peça ajuda a um responsável por perto.</RoutineText></RoutineBox>;
export function GuidedTaskView({task,logo,focused,busy,error,clock,onStart,onStep,onFocus,onBack,onSubmit,onResume}:{task:GuidedTask;logo:ReactNode;focused:boolean;busy:boolean;error?:AccessError;clock?:ReactNode;onStart:()=>void;onStep:(id:string)=>void;onFocus:()=>void;onBack:()=>void;onSubmit?:()=>void;onResume?:()=>void}){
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
 const completion=<CompletionFeedback task={task} busy={busy} onSubmit={onSubmit} onResume={onResume}/>;
 const stepAction=current&&canExecute?<RoutineAction kind="primary" label="Marcar etapa como feita" testID="guided-step-done" disabled={busy} onPress={()=>onStep(current.id)}/>:null;
 return <RoutineFrame quiet={inFocus} logo={inFocus?<RoutineText heading size={20} bold>Modo foco</RoutineText>:logo} action={action}>
  <GuidedTaskHeading wide={wide} icon={<RoutineIconTile testID="guided-main-icon" name={task.iconKey} fill={brand.honey} size={48}/>}>
   <RoutineText size={wide?28:22} bold heading level={1} testID="guided-main-title">{task.title}</RoutineText><RoutineStatus label={statusLabels[task.status]} kind={task.status}/>
  </GuidedTaskHeading>
  {!inFocus&&task.description&&<RoutineText color={brand.muted}>{task.description}</RoutineText>}
  {!inFocus&&task.status!=='returned'&&task.latestReturn&&<RoutineBox><ReturnFeedbackLabel feedback={task.latestReturn} attemptNumber={task.attemptNumber} testID="guided-return-history"/></RoutineBox>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
  {task.status==='pending'?<>
   <RoutineBox><RoutineText size={20} bold heading>Vamos começar?</RoutineText><RoutineText>Faça uma etapa de cada vez, no seu ritmo.</RoutineText><RoutineAction kind="primary" label="Começar atividade" testID="guided-start" disabled={busy} onPress={onStart}/></RoutineBox><StepList task={task}/>{help}
  </>:canExecute?<RoutineStack gap={10}>
   {!inFocus&&<RoutineRow wrap testID="guided-mode-toolbar"><RoutineFlex basis={120}><RoutineText size={20} bold heading>Atividade guiada</RoutineText></RoutineFlex><RoutineAction kind="soft" label="Entrar no foco" onPress={toggleFocus} testID="guided-focus-enter"/></RoutineRow>}
   {wide?<RoutineColumns wide><RoutineFlex grow={1.6}>{stepCard}{stepAction}{task.steps.length===0&&completion}{!inFocus&&<StepList task={task}/>}</RoutineFlex><RoutineFlex>{clock}{help}</RoutineFlex></RoutineColumns>:
    <RoutineStack>{stepCard}{clock}{stepAction}{task.steps.length===0&&completion}{!inFocus&&<StepList task={task}/>}{help}</RoutineStack>}
  </RoutineStack>:<>
   {task.status==='awaiting_approval'||task.status==='completed'||task.status==='returned'||task.status==='in_progress'&&onSubmit?completion:<RoutineBox><RoutineText size={18} bold heading>{task.status==='in_progress'?'Etapas feitas':'Atividade indisponível para execução'}</RoutineText><RoutineText>{task.status==='in_progress'?'Você fez as etapas. Volte para Meu dia. A atividade ainda está em andamento.':'Consulte o estado da atividade em Meu dia.'}</RoutineText></RoutineBox>}<StepList task={task}/>
  </>}
 </RoutineFrame>;
}
