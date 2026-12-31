import { type ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { routineTone } from './tokens';

export function GuidedStepRow({icon,children,first,last,testID}:{icon:ReactNode;children:ReactNode;first:boolean;last:boolean;testID:string}){
 return <XStack testID={testID} minWidth={0} alignItems="flex-start" gap={12} paddingTop={first?4:12} paddingBottom={last?4:12} borderTopWidth={first?0:1} borderColor={routineTone.line}>
  <YStack paddingTop={3} flexShrink={0}>{icon}</YStack><YStack flexGrow={1} flexBasis={0} flexShrink={1} minWidth={0} gap={2}>{children}</YStack>
 </XStack>;
}
