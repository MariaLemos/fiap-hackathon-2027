'use client';
import { useRoutineCompactScale,RoutineShortcutContent,RoutineStack,RoutineText,RoutineColumns,RoutineFlex } from '@hackathon/ui';
import { routes,useAppNavigation } from '../navigation';
export function Shortcuts({wide}:{wide:boolean}){
 const {Link}=useAppNavigation();
 const compactScale=useRoutineCompactScale();
 const agenda=<Link to={routes.agenda} label="Ver agenda" tone="agenda"><RoutineShortcutContent name="calendar" label="Ver agenda" wide={wide}/></Link>;
 const rewards=<Link to={routes.rewards} label="Ver recompensas" tone="rewards"><RoutineShortcutContent name="gift" label="Ver recompensas" wide={wide}/></Link>;
 return <RoutineStack gap={8}>
  {!wide&&<RoutineText size={20} bold heading>Atalhos</RoutineText>}
  {wide||compactScale?<RoutineStack testID="routine-shortcuts">{agenda}{rewards}</RoutineStack>:
   <RoutineColumns wide testID="routine-shortcuts"><RoutineFlex basis={128}>{agenda}</RoutineFlex><RoutineFlex basis={128}>{rewards}</RoutineFlex></RoutineColumns>}
 </RoutineStack>;
}
