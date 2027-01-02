import type { ReactNode } from 'react';
import type { Reward } from '@hackathon/core';
import { brand,Card,RoutineFlex,RoutineIconTile,RoutineRow,RoutineStack,RoutineText } from '@hackathon/ui';
import { formatPoints } from '../completion/points-history-format';

export function RewardCard({reward,actions,notice}:{reward:Reward;actions?:ReactNode;notice?:ReactNode}){
  return <Card testID={'reward-card-'+reward.id} gap={12}>
    <RoutineRow gap={12} wrap>
      <RoutineIconTile name={reward.iconKey??'gift'} size={48} color={brand.primary}/>
      <RoutineFlex>
        <RoutineStack gap={4}>
          <RoutineText bold>{reward.title}</RoutineText>
          <RoutineText color={brand.primary} bold>{formatPoints(reward.cost)} pontos</RoutineText>
          {reward.description&&<RoutineText color={brand.muted}>{reward.description}</RoutineText>}
        </RoutineStack>
      </RoutineFlex>
    </RoutineRow>
    {notice}
    {actions}
  </Card>;
}
