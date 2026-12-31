'use client';
import type { ReactNode } from 'react';
import { highlightedOccurrence,occurrencePeriod,orderedOccurrences,taskPeriods,type ChildDay } from '@hackathon/core';
import { brand,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineFlex,RoutineAction,RoutineIconTile,RoutineHero,RoutinePeriodHeader,RoutineColumns } from '@hackathon/ui';
import { periods,taskAction } from './routine-format';
import { TaskMeta } from './task-meta';
import { TaskCard } from './task-card';
import { PriorRetriesSection } from './prior-retries-section';
export function DayContent({day,refresh,busy=false,showRefresh=true,shortcuts,choices,onOpenTask}:{day:ChildDay;refresh:()=>void;busy?:boolean;showRefresh?:boolean;shortcuts?:ReactNode;choices?:ReactNode;onOpenTask?:(id:string)=>void}){
 const wide=useRoutineWide(),ordered=orderedOccurrences(day.occurrences),featured=highlightedOccurrence(ordered);
 const hero=<RoutineHero wide={wide}>{featured?<><RoutineIconTile name={featured.iconKey} size={52} fill={brand.iconLavender}/><RoutineFlex><TaskMeta task={featured} today={day.localDate} hero/>{onOpenTask&&<RoutineAction kind="soft" label={taskAction(featured)+' '+featured.title} display={taskAction(featured)} onPress={()=>onOpenTask(featured.id)} testID="routine-open-featured"/>}</RoutineFlex></>:<RoutineFlex><RoutineText color={brand.surface}>{ordered.length?'Nenhuma atividade para iniciar agora.':'Nenhuma atividade programada para hoje.'}</RoutineText></RoutineFlex>}</RoutineHero>;
 return <>
  {showRefresh&&<RoutineAction label="Atualizar Meu dia" icon="refresh" disabled={busy} onPress={refresh} testID="routine-day-refresh"/>}
  {wide&&shortcuts?<RoutineColumns wide testID="routine-day-top"><RoutineFlex grow={2}>{hero}</RoutineFlex><RoutineFlex>{shortcuts}</RoutineFlex></RoutineColumns>:hero}
  <PriorRetriesSection tasks={day.pastRetries??[]} today={day.localDate} onOpenTask={onOpenTask}/>
  {choices}
  <RoutineText size={22} bold heading>Sua rotina</RoutineText>
  <RoutineColumns wide={wide} testID="routine-periods">
   {taskPeriods.map(period=>{const card=<RoutineBox stretch={wide} testID={'routine-period-'+period}><RoutinePeriodHeader name={period} label={periods[period]}/>
     {ordered.filter(o=>occurrencePeriod(o)===period).length===0?<RoutineText size={14} color={brand.muted}>Nenhuma atividade neste período.</RoutineText>:
      ordered.filter(o=>occurrencePeriod(o)===period).map(o=>o.id===featured?.id?
       <RoutineStack key={o.id} gap={2} testID="routine-featured-reference"><RoutineText bold>{o.title}</RoutineText><RoutineText size={14} color={brand.muted}>Em destaque acima</RoutineText></RoutineStack>:<TaskCard key={o.id} task={o} today={day.localDate} onOpen={onOpenTask}/>)}
    </RoutineBox>;return wide?<RoutineFlex key={period}>{card}</RoutineFlex>:<RoutineStack key={period}>{card}</RoutineStack>;})}
  </RoutineColumns>
  {!wide&&shortcuts}
 </>;
}
