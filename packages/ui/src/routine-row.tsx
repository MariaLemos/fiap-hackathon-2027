import { type ReactNode } from 'react';
import { XStack } from 'tamagui';

export function RoutineRow({children,gap=12,testID,wrap=false}:{children:ReactNode;gap?:number;testID?:string;wrap?:boolean}){return <XStack gap={gap} minWidth={0} alignItems="center" flexWrap={wrap?'wrap':'nowrap'} testID={testID}>{children}</XStack>;}
