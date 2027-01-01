import type { GuidedTask } from '@hackathon/core';
import { RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { historyTimestamp } from './points-history-format';
export function ReturnFeedbackLabel({feedback,attemptNumber,onDark=false,testID}:{feedback:NonNullable<GuidedTask['latestReturn']>;attemptNumber?:number;onDark?:boolean;testID:string}){
 const textColor=onDark?brand.surface:brand.ink, detailColor=onDark?brand.surface:brand.muted;
 return <RoutineStack gap={3} fullWidth testID={testID}>
  <RoutineText size={14} bold color={textColor}>Orientação do responsável</RoutineText>
  <RoutineText size={14} color={textColor}>{feedback.feedback}</RoutineText>
  <RoutineText size={13} color={detailColor}>{feedback.actorName} · {historyTimestamp(feedback.returnedAt)}</RoutineText>
  {attemptNumber!==undefined&&<RoutineText size={13} color={detailColor}>Tentativa atual: {attemptNumber}</RoutineText>}
 </RoutineStack>;
}
