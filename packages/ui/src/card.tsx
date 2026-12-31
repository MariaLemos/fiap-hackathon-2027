import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { brand,routineTone,type RoutineColor } from './tokens';

/** Shared structural card. Status colors remain explicit, independent of card tone. */
export function Card({children,testID,fill=brand.surface,outlined=true,padding=16,gap=12,radius=20,stretch=false}:{
 children:ReactNode;testID?:string;fill?:RoutineColor;outlined?:boolean;padding?:number;gap?:number;radius?:number;stretch?:boolean;
}){
 return <YStack testID={testID} flexGrow={stretch?1:undefined} minWidth={0} backgroundColor={fill}
  borderRadius={radius} padding={padding} gap={gap} borderWidth={outlined?1:0} borderColor={routineTone.line}>{children}</YStack>;
}
