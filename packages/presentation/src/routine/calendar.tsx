'use client';
import type { WeeklyTaskActionRenderer } from './task-card';
import { addLocalDays,type ChildWeek,type OccurrenceSummary } from '@hackathon/core';
import { WeeklyDayStrip } from '@hackathon/ui';
import { CalendarCard } from './calendar-card';
/** Always keep the seven dates in chronological DOM order. */
export function Calendar({week,items,childNames,renderTaskAction}:{week:ChildWeek;items:OccurrenceSummary[];childNames?:ReadonlyMap<string,string>;renderTaskAction?:WeeklyTaskActionRenderer}){
 const days=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'].map((label,i)=>{const date=addLocalDays(week.weekStart,i);return {label,date,tasks:items.filter(o=>o.scheduledDate===date)};});
 const todayIndex=days.findIndex(day=>day.date===week.localDate);
 return <WeeklyDayStrip initialIndex={todayIndex<0?0:todayIndex} days={days.map(day=>({date:day.date,content:<CalendarCard day={day} today={week.localDate} childNames={childNames} renderTaskAction={renderTaskAction}/>}))}/>;
}
