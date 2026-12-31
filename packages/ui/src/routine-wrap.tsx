import { type ReactNode } from 'react';
import { XStack } from 'tamagui';

export function RoutineWrap({children,gap=12,testID}:{children:ReactNode;gap?:number;testID?:string}){return <XStack gap={gap} flexWrap="wrap" width="100%" alignItems="stretch" testID={testID}>{children}</XStack>;}
