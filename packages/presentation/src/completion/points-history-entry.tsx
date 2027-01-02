import type { PointsEntry } from '@hackathon/core';
import { Card,RoutineText,RoutineRow,RoutineFlex,brand } from '@hackathon/ui';
import { formatPoints,historyTimestamp } from './points-history-format';
export function PointsHistoryEntry({entry,childId,profileId,timezone}:{entry:PointsEntry;childId:string;profileId:string;timezone?:string}){
 const debit=entry.kind==='debit';
 const action=debit?'Resgatado':'Confirmado';
 const actor=action+(entry.actorId===profileId?' por você':entry.actorId===childId?' pela criança':' por responsável');
 return <Card testID={'points-history-entry-'+entry.id} padding={12} gap={4}>
  <RoutineRow gap={8} wrap>
   <RoutineFlex><RoutineText bold>{entry.title}</RoutineText></RoutineFlex>
   <RoutineText bold color={brand.primary}>{debit?'':'+'}{formatPoints(entry.amount)} pontos</RoutineText>
  </RoutineRow>
  <RoutineText size={14} color={brand.muted}>{historyTimestamp(entry.createdAt,timezone)}</RoutineText>
  <RoutineText size={14} color={brand.muted}>{actor}</RoutineText>
 </Card>;
}
