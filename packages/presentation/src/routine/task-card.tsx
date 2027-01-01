'use client';
import type { ReactNode } from 'react';
import type { OccurrenceSummary } from '@hackathon/core';
import { brand,RoutineStack,RoutineRow,RoutineIconTile,RoutineFlex,RoutineText,RoutineAction } from '@hackathon/ui';
import { taskAction } from './routine-format';
import { TaskMeta } from './task-meta';
export function TaskCard({task,today,onOpen,childName,action}:{task:OccurrenceSummary;today:string;onOpen?:(id:string)=>void;childName?:string;action?:ReactNode}){
 return <RoutineStack gap={8}><RoutineRow gap={8}><RoutineIconTile name={task.iconKey} size={34} color={brand.primary}/><RoutineFlex>{childName&&<RoutineText size={13} bold color={brand.primary}>{childName}</RoutineText>}<TaskMeta task={task} today={today} focusTitle={Boolean(action)}/></RoutineFlex></RoutineRow>{onOpen&&<RoutineAction kind="soft" label={taskAction(task)+' '+task.title} display={taskAction(task)} onPress={()=>onOpen(task.id)} testID={'routine-open-'+task.id}/>}{action}</RoutineStack>;
}
