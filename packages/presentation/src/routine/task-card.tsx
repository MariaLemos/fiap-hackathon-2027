'use client';
import type { ReactNode } from 'react';
import type { OccurrenceSummary } from '@hackathon/core';
import { brand,Card,RoutineStack,RoutineRow,RoutineIconTile,RoutineFlex,RoutineText,RoutineAction } from '@hackathon/ui';
import { taskAction } from './routine-format';
import { TaskMeta } from './task-meta';
export type WeeklyTaskCardRender=(action?:ReactNode,headerAction?:ReactNode)=>ReactNode;
export type WeeklyTaskActionRenderer=(task:OccurrenceSummary,renderCard:WeeklyTaskCardRender)=>ReactNode;
export function TaskCard({task,today,onOpen,childName,action,weekly=false,headerAction,focusTitle=false}:{task:OccurrenceSummary;today:string;onOpen?:(id:string)=>void;childName?:string;action?:ReactNode;weekly?:boolean;headerAction?:ReactNode;focusTitle?:boolean}){
 if(weekly)return <Card padding={8} radius={12} gap={8} fill={brand.surface} testID={'routine-week-task-'+task.id}>
  {childName&&<RoutineText size={13} bold color={brand.primary}>{childName}</RoutineText>}
  <TaskMeta task={task} today={today} focusTitle={focusTitle} titleAction={headerAction}
   metadataIcon={<RoutineIconTile name={task.iconKey} size={26} color={brand.primary}/>}/>
  {action}
 </Card>;
 return <RoutineStack gap={8}><RoutineRow gap={8}><RoutineIconTile name={task.iconKey} size={34} color={brand.primary}/><RoutineFlex>{childName&&<RoutineText size={13} bold color={brand.primary}>{childName}</RoutineText>}<TaskMeta task={task} today={today} focusTitle={Boolean(action)}/></RoutineFlex></RoutineRow>{onOpen&&<RoutineAction kind="soft" label={taskAction(task)+' '+task.title} display={taskAction(task)} onPress={()=>onOpen(task.id)} testID={'routine-open-'+task.id}/>}{action}</RoutineStack>;
}
