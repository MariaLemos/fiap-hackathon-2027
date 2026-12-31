import type { ReactNode } from 'react';
import { Text } from 'tamagui';
import { brand,type RoutineColor } from './tokens';

export function BodyText({children,size=16,bold=false,color=brand.ink,testID,center=false,lineHeight=1.5}:{
 children:ReactNode;size?:number;bold?:boolean;color?:RoutineColor|'color';testID?:string;center?:boolean;lineHeight?:number;
}){
 return <Text testID={testID} fontFamily="brand" fontSize={size} lineHeight={lineHeight} fontWeight={bold?'700':'400'}
  color={color} flexShrink={1} maxWidth="100%" textAlign={center?'center':'left'}>{children}</Text>;
}
