'use client';
import { orderedOccurrences,type OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineBox,RoutineStack,RoutineText } from '@hackathon/ui';
import { routineDateLabel } from './routine-format';
import { TaskCard } from './task-card';

/** Keep actionable retries separate from the original schedule; do not relabel them as today's tasks. */
export function PriorRetriesSection({tasks,today,onOpenTask}:{tasks:readonly OccurrenceSummary[];today:string;onOpenTask?:(id:string)=>void}){
 if(!tasks.length)return null;
 return <RoutineBox testID="routine-prior-retries">
  <RoutineText heading size={20} bold color={brand.primary}>Atividades de dias anteriores</RoutineText>
  <RoutineText size={14} color={brand.muted}>Você pode retomar estas atividades sem perder as etapas já feitas.</RoutineText>
  <RoutineStack gap={12}>
   {orderedOccurrences(tasks).map(task=><RoutineStack key={task.id} gap={4} testID={'routine-prior-retry-'+task.id}>
    <RoutineText size={13} color={brand.muted}>Data original: {routineDateLabel(task.scheduledDate)}</RoutineText>
    <TaskCard task={task} today={today} onOpen={onOpenTask}/>
   </RoutineStack>)}
  </RoutineStack>
 </RoutineBox>;
}
