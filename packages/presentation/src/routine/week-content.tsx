'use client';
import type { ReactNode } from 'react';
import { orderedOccurrences,weeklyCounts,type ChildWeek,type OccurrenceSummary } from '@hackathon/core';
import { useRoutineWide,RoutineCountRow,RoutineCountCard,RoutineText,AccessNotice } from '@hackathon/ui';
import { Calendar } from './calendar';
export function WeekContent({week,childNames,childName,renderTaskAction}:{week:ChildWeek;childNames?:ReadonlyMap<string,string>;childName?:string;renderTaskAction?:(task:OccurrenceSummary)=>ReactNode}){
 const wide=useRoutineWide(),counts=weeklyCounts(week.occurrences),items=orderedOccurrences(week.occurrences);
 return <>
  <RoutineCountRow>
   <RoutineCountCard testID="routine-count-completed" value={counts.completed} label="Concluídas" tone="support" wide={wide}/>
   <RoutineCountCard testID="routine-count-pending" value={counts.pending} label="Pendentes" wide={wide}/>
   <RoutineCountCard testID="routine-count-awaiting" value={counts.awaiting} label="Aguardando confirmação" tone="waiting" wide={wide}/>
  </RoutineCountRow>
  <RoutineText size={22} bold heading>Atividades da semana</RoutineText>
  {items.length===0?<AccessNotice kind="info">{childName?`Nenhuma atividade nesta semana para ${childName}.`:'Nenhuma atividade nesta semana.'}</AccessNotice>:null}
  <Calendar week={week} items={items} childNames={childNames} renderTaskAction={renderTaskAction}/>
 </>;
}
