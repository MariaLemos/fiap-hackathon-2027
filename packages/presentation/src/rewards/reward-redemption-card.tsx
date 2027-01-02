import type { ReactNode } from 'react';
import type { RewardRedemption } from '@hackathon/core';
import { brand,Card,RoutineFlex,RoutineIconTile,RoutineRow,RoutineStack,RoutineText } from '@hackathon/ui';
import { formatPoints,historyTimestamp } from '../completion/points-history-format';

export function RewardRedemptionCard({redemption,profileId,timezone,actions}:{
  redemption:RewardRedemption;profileId:string;timezone?:string;actions?:ReactNode;
}){
  const delivered=redemption.status==='fulfilled';
  return <Card testID={'redemption-card-'+redemption.id} gap={8}>
    <RoutineRow gap={12} wrap>
      <RoutineIconTile name={delivered?'check':'gift'} size={40} color={brand.primary}/>
      <RoutineFlex>
        <RoutineStack gap={4}>
          <RoutineText bold>{redemption.title}</RoutineText>
          <RoutineText color={brand.primary}>{formatPoints(redemption.cost)} pontos usados</RoutineText>
          <RoutineText bold>{delivered?'Entregue':'Aguardando entrega'}</RoutineText>
        </RoutineStack>
      </RoutineFlex>
    </RoutineRow>
    <RoutineText size={14} color={brand.muted}>Resgatado por {redemption.actorId===profileId?'você':redemption.actorName} · {historyTimestamp(redemption.redeemedAt,timezone)}</RoutineText>
    {redemption.status==='fulfilled'&&<RoutineText size={14} color={brand.muted}>Entregue por {redemption.fulfilledById===profileId?'você':redemption.fulfilledByName} · {historyTimestamp(redemption.fulfilledAt,timezone)}</RoutineText>}
    {actions}
  </Card>;
}
