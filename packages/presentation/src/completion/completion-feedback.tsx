'use client';
import { AccessNotice,Button,Card,Heading,RoutineText,brand,taskStatusColors } from '@hackathon/ui';
import type { GuidedTask } from '@hackathon/core';
import { ReturnFeedbackLabel } from './return-feedback-label';
import { ConfirmationProvenanceLabel } from './confirmation-provenance-label';

/** The server status is the only evidence of registration or confirmation. */
export function CompletionFeedback({task,busy,onSubmit,onResume}:{task:GuidedTask;busy:boolean;onSubmit?:()=>void;onResume?:()=>void}){
 const awaiting=task.status==='awaiting_approval',done=task.status==='completed';
 if(awaiting||done)return <Card fill={done?taskStatusColors.completed.fill:brand.surface} testID="guided-completion-feedback">
  <Heading level={2} size={20} programmaticFocus testID="guided-completion-heading">{done?'Atividade concluída!':'Aguardando confirmação'}</Heading>
  <AccessNotice kind="info">{done?'Sua atividade foi confirmada. Consulte seus pontos em Meu dia.':'Seu responsável vai conferir a atividade. Os pontos são creditados somente após a confirmação.'}</AccessNotice>
  {done&&task.confirmation&&<ConfirmationProvenanceLabel confirmation={task.confirmation} testID="guided-confirmation-provenance"/>}
 </Card>;
 if(task.status==='returned')return <Card testID="guided-returned-feedback">
  <Heading level={2} size={20}>Vamos tentar de novo?</Heading>
  <RoutineText>As etapas que você já fez continuam registradas. Leia a orientação e retome quando estiver pronto.</RoutineText>
  {task.latestReturn&&<ReturnFeedbackLabel feedback={task.latestReturn} attemptNumber={task.attemptNumber} testID="guided-return-feedback"/>}
  {onResume&&<Button variant="primary" testID="guided-resume" disabled={busy} onPress={onResume}>{busy?'Retomando…':'Retomar atividade'}</Button>}
 </Card>;
 if(task.status!=='in_progress'||task.steps.some(step=>!step.done)||!onSubmit)return null;
 return <Card testID="guided-completion-ready">
  <Heading level={2} size={18} programmaticFocus testID="guided-completion-ready-heading">Tudo pronto?</Heading>
  <RoutineText>Registre quando tiver terminado a atividade.</RoutineText>
  <Button variant="primary" testID="guided-submit" disabled={busy} onPress={onSubmit}>{busy?'Registrando…':'Registrar atividade feita'}</Button>
 </Card>;
}
