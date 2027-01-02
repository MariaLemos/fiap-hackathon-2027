'use client';
import type { ReactNode } from 'react';
import { brand,useRoutineWide,RoutineFrame,RoutineAction,RoutineRow,RoutineFlex,RoutineText } from '@hackathon/ui';
import { routes,useAppNavigation } from '../navigation';
export function WeekHeader({refresh,createTask,busy=false,controls,children}:{refresh?:()=>void;createTask?:()=>void;busy?:boolean;controls?:ReactNode;children:ReactNode}){
 const nav=useAppNavigation(),wide=useRoutineWide();
 return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineRow gap={4}><RoutineAction label="Atualizar painel semanal" display="" icon="refresh" disabled={busy||!refresh} onPress={()=>refresh?.()} testID="routine-week-refresh"/><RoutineAction label="Nova tarefa" display="" icon="plus" disabled={!createTask} onPress={()=>createTask?.()} testID="routine-week-new-task"/></RoutineRow>}>
  <RoutineRow wrap gap={12} testID="routine-week-header">
   <RoutineFlex basis={250}><RoutineText heading level={1} size={wide?32:28} bold color={brand.primary}>Painel semanal</RoutineText><RoutineText color={brand.muted}>Acompanhe a rotina da família</RoutineText></RoutineFlex>
   {wide&&controls&&<RoutineFlex basis={380} grow={0}>{controls}</RoutineFlex>}
  </RoutineRow>
  {!wide&&controls}
  {children}
  <RoutineRow>{!wide&&<RoutineFlex/>}<RoutineAction kind="plain" label="Voltar para família" icon="left" onPress={()=>nav.replace(routes.family)}/><RoutineFlex/></RoutineRow>
 </RoutineFrame>;
}
