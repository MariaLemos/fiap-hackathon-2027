import type { GroupChoiceItem } from '@hackathon/core';
import { RoutineFlex,RoutineIconTile,RoutineRow,RoutineStatus,RoutineText,brand,routineTone } from '@hackathon/ui';
const statuses={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
export function ItemMeta({item,position}:{item:GroupChoiceItem;position?:number}){
 return <RoutineRow gap={10}><RoutineIconTile name={item.iconKey} size={36} fill={routineTone.honey} color={brand.primary}/>
  <RoutineFlex><RoutineText bold>{position===undefined?item.title:position+'. '+item.title}</RoutineText>
   {item.durationMinutes!==null&&<RoutineText size={13} color={brand.muted}>{item.durationMinutes} min</RoutineText>}
   {item.status&&<RoutineStatus kind={item.status} label={statuses[item.status]}/>}
  </RoutineFlex></RoutineRow>;
}
