import { type ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { RoutineFlex } from './routine-flex';

export function GuidedTaskHeading({icon,children,wide}:{icon:ReactNode;children:ReactNode;wide:boolean}){
 return <XStack minWidth={0} alignItems="flex-start" gap={12}>
  <YStack paddingTop={wide?6:4} flexShrink={0}>{icon}</YStack><RoutineFlex>{children}</RoutineFlex>
 </XStack>;
}
