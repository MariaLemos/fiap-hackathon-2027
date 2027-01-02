import { type ReactNode } from 'react';
import { YStack } from 'tamagui';

export function RoutineFlex({children,grow=1,basis=0,testID}:{children?:ReactNode;grow?:number;basis?:number|'auto';testID?:string}){return <YStack flexGrow={grow} flexBasis={basis} flexShrink={1} minWidth={0} gap={4} testID={testID}>{children}</YStack>;}
