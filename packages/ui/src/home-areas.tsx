import type { ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { useRoutineWide } from './routine-responsive';

export function HomeAreas({children}:{children:ReactNode}){
 const wide=useRoutineWide();
 return wide?<XStack minWidth={0} gap={24} alignItems="stretch" testID="home-areas">{children}</XStack>:
  <YStack gap={16} minWidth={0} testID="home-areas">{children}</YStack>;
}
