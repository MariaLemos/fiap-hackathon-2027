'use client';
import { occurrencePeriod,type OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineStack,RoutineText,RoutineStatus } from '@hackathon/ui';
import { categories,periods,status } from './routine-format';
export function TaskMeta({task,today,hero=false}:{task:OccurrenceSummary;today:string;hero?:boolean}){
 const late=task.scheduledDate<today&&(task.status==='pending'||task.status==='returned'||task.status==='in_progress');
 return <RoutineStack gap={4}>
  <RoutineText size={hero?20:16} bold color={hero?brand.surface:brand.ink}>{task.title}</RoutineText>
  <RoutineText size={14} color={hero?brand.surface:brand.muted}>{categories[task.category]} · {task.scheduledTime??periods[occurrencePeriod(task)]}</RoutineText>
  <RoutineStatus label={status[task.status]+(late?' · Atrasada':'')} kind={task.status} overdue={late}/>
 </RoutineStack>;
}
