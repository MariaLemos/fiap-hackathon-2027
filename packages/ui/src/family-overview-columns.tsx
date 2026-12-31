import type { ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { useWindowDimensions } from 'react-native';
import { useRoutineWide } from './routine-responsive';

export function FamilyOverviewColumns({profiles,create}:{profiles:ReactNode;create:ReactNode}){
 const wide=useRoutineWide(),{width}=useWindowDimensions();
 return wide&&width>=900?<XStack testID="family-overview-columns" minWidth={0} gap={20} alignItems="flex-start">
  <YStack testID="family-profiles-column" flexGrow={0.8} flexBasis={0} flexShrink={1} minWidth={0} gap={16}>{profiles}</YStack>
  <YStack testID="family-create-column" flexGrow={1.2} flexBasis={0} flexShrink={1} minWidth={0} gap={16}>{create}</YStack>
 </XStack>:<YStack testID="family-overview-columns" minWidth={0} gap={16}>
  <YStack testID="family-profiles-column" gap={16} minWidth={0}>{profiles}</YStack>
  <YStack testID="family-create-column" gap={16} minWidth={0}>{create}</YStack>
 </YStack>;
}
