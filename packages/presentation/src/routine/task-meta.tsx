'use client';
import type { ReactNode } from 'react';
import { occurrencePeriod,type OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineStack,RoutineText,RoutineStatus,RoutineRow,RoutineFlex } from '@hackathon/ui';
import { ReturnFeedbackLabel } from '../completion/return-feedback-label';
import { ConfirmationProvenanceLabel } from '../completion/confirmation-provenance-label';
import { categories,periods,status } from './routine-format';
export function TaskMeta({task,today,hero=false,focusTitle=false,titleAction,metadataIcon}:{task:OccurrenceSummary;today:string;hero?:boolean;focusTitle?:boolean;titleAction?:ReactNode;metadataIcon?:ReactNode}){
 const late=task.scheduledDate<today&&(task.status==='pending'||task.status==='returned'||task.status==='in_progress');
 const title=<RoutineText size={hero?20:16} bold color={hero?brand.surface:brand.ink} heading={focusTitle} level={3} programmaticFocus={focusTitle} testID={focusTitle?'routine-task-title-'+task.id:undefined}>{task.title}</RoutineText>;
 const metadata=<RoutineText size={14} color={hero?brand.surface:brand.muted}>{categories[task.category]} · {task.scheduledTime??periods[occurrencePeriod(task)]}</RoutineText>;
 return <RoutineStack gap={4}>
  {titleAction?<RoutineRow gap={6}><RoutineFlex>{title}</RoutineFlex>{titleAction}</RoutineRow>:title}
  {metadataIcon?<RoutineRow gap={6}>{metadataIcon}<RoutineFlex>{metadata}</RoutineFlex></RoutineRow>:metadata}
  <RoutineStatus label={status[task.status]+(late?' · Atrasada':'')} kind={task.status} overdue={late}/>
  {task.latestReturn&&<ReturnFeedbackLabel feedback={task.latestReturn} attemptNumber={task.attemptNumber} onDark={hero} testID={'routine-return-feedback-'+task.id}/>}
  {task.status==='completed'&&task.confirmation&&<ConfirmationProvenanceLabel confirmation={task.confirmation} testID={'routine-confirmation-'+task.id}/>}
 </RoutineStack>;
}
