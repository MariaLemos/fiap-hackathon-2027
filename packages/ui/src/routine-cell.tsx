import { type ReactNode } from 'react';
import { YStack } from 'tamagui';

export function RoutineCell({children,basis=128,testID}:{children:ReactNode;basis?:number;testID?:string}){return <YStack flexGrow={1} flexShrink={1} flexBasis={basis} minWidth={0} maxWidth="100%" testID={testID}>{children}</YStack>;}
