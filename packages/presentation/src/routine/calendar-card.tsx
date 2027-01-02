'use client';
import { Fragment } from 'react';
import type { OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineBox,RoutineText,RoutineStack } from '@hackathon/ui';
import { routineDateLabel } from './routine-format';
import { TaskCard,type WeeklyTaskActionRenderer,type WeeklyTaskCardRender } from './task-card';
type CalendarDay={label:string;date:string;tasks:OccurrenceSummary[]};
export function CalendarCard({day,today,childNames,renderTaskAction}:{day:CalendarDay;today:string;childNames?:ReadonlyMap<string,string>;renderTaskAction?:WeeklyTaskActionRenderer}){
 return <RoutineBox testID={'routine-calendar-'+day.date} stretch>
  <RoutineStack gap={2}><RoutineText size={16} bold heading>{day.label}</RoutineText><RoutineText size={13} color={brand.muted}>{routineDateLabel(day.date)}</RoutineText></RoutineStack>
  {day.tasks.length?day.tasks.map(task=>{
   const renderCard:WeeklyTaskCardRender=(action,headerAction)=><TaskCard weekly task={task} today={today} childName={childNames?.get(task.id)} action={action} headerAction={headerAction} focusTitle={Boolean(renderTaskAction)}/>;
   return <Fragment key={task.id}>{renderTaskAction?renderTaskAction(task,renderCard):renderCard()}</Fragment>;
  }):<RoutineText size={13} color={brand.muted}>Sem atividades</RoutineText>}
 </RoutineBox>;
}
