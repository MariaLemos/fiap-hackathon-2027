import { type ReactNode } from 'react';
import { YStack } from 'tamagui';

export function RoutineStack({children,gap=12,testID,fullWidth=false}:{children:ReactNode;gap?:number;testID?:string;fullWidth?:boolean}){return <YStack minWidth={0} width={fullWidth?'100%':undefined} maxWidth={fullWidth?'100%':undefined} flexShrink={fullWidth?1:undefined} gap={gap} testID={testID}>{children}</YStack>;}
