'use client';
import { occurrencePeriod,type OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineStack,RoutineText,RoutineStatus } from '@hackathon/ui';
import { ReturnFeedbackLabel } from '../completion/return-feedback-label';
import { ConfirmationProvenanceLabel } from '../completion/confirmation-provenance-label';
import { categories,periods,status } from './routine-format';
export function TaskMeta({task,today,hero=false,focusTitle=false}:{task:OccurrenceSummary;today:string;hero?:boolean;focusTitle?:boolean}){
 const late=task.scheduledDate<today&&(task.status==='pending'||task.status==='returned'||task.status==='in_progress');
 return <RoutineStack gap={4}>
  <RoutineText size={hero?20:16} bold color={hero?brand.surface:brand.ink} heading={focusTitle} level={3} programmaticFocus={focusTitle} testID={focusTitle?'routine-task-title-'+task.id:undefined}>{task.title}</RoutineText>
  <RoutineText size={14} color={hero?brand.surface:brand.muted}>{categories[task.category]} · {task.scheduledTime??periods[occurrencePeriod(task)]}</RoutineText>
  <RoutineStatus label={status[task.status]+(late?' · Atrasada':'')} kind={task.status} overdue={late}/>
  {task.latestReturn&&<ReturnFeedbackLabel feedback={task.latestReturn} attemptNumber={task.attemptNumber} onDark={hero} testID={'routine-return-feedback-'+task.id}/>}
  {task.status==='completed'&&task.confirmation&&<ConfirmationProvenanceLabel confirmation={task.confirmation} testID={'routine-confirmation-'+task.id}/>}
 </RoutineStack>;
}
