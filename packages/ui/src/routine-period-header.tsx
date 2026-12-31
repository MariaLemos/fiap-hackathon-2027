import { routineTone } from './tokens';
import { RoutineRow } from './routine-row';
import { RoutineFlex } from './routine-flex';
import { RoutineIconTile } from './routine-icon-tile';
import { RoutineText } from './routine-text';

export function RoutinePeriodHeader({name,label}:{name:string;label:string}){
 const fill=name==='afternoon'?routineTone.mint:routineTone.lavender;
 return <RoutineRow gap={12} testID={'routine-period-'+name+'-header'}><RoutineIconTile name={name} fill={fill} testID={'routine-period-'+name+'-icon'}/><RoutineFlex><RoutineText size={18} bold heading testID={'routine-period-'+name+'-label'}>{label}</RoutineText></RoutineFlex></RoutineRow>;
}
