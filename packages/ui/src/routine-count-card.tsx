import { YStack } from 'tamagui';
import { brand,taskStatusColors,routineTone } from './tokens';
import { useRoutineCompactScale } from './routine-responsive';
import { RoutineRow } from './routine-row';
import { RoutineFlex } from './routine-flex';
import { RoutineIconTile } from './routine-icon-tile';
import { RoutineText } from './routine-text';

export function RoutineCountCard({value,label,testID,tone='neutral',wide=false}:{value:number;label:string;testID:string;tone?:'neutral'|'support'|'waiting';wide?:boolean}){
 const large=useRoutineCompactScale();
 const name=tone==='support'?'check':tone==='waiting'?'hourglass':'clock',palette=taskStatusColors[tone==='support'?'completed':tone==='waiting'?'awaiting_approval':'pending'];
 return <YStack flexGrow={1} flexBasis={large?280:tone==='waiting'&&!wide?250:128} minWidth={128} maxWidth="100%" testID={testID} backgroundColor={brand.surface} borderColor={routineTone.line} borderWidth={1} padding={12} gap={6} borderRadius={14}>
  {wide||tone==='waiting'?<RoutineRow gap={10}><RoutineIconTile name={name} fill={palette.fill} color={palette.text}/><RoutineFlex><RoutineText size={25} bold>{value}</RoutineText><RoutineText size={14} bold color={brand.muted}>{label}</RoutineText></RoutineFlex></RoutineRow>:<><RoutineRow gap={8}><RoutineIconTile name={name} fill={palette.fill} color={palette.text} size={30}/><RoutineText size={25} bold>{value}</RoutineText></RoutineRow><RoutineText size={14} bold color={brand.muted}>{label}</RoutineText></>}
 </YStack>;
}
