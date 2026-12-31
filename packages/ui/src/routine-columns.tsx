import { type ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';

export function RoutineColumns({children,wide=false,testID}:{children:ReactNode;wide?:boolean;testID?:string}){return wide?<XStack gap={12} alignItems="stretch" testID={testID}>{children}</XStack>:<YStack gap={12} testID={testID}>{children}</YStack>;}
