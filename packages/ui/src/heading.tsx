import type { ReactNode } from 'react';
import { Text,isWeb } from 'tamagui';
import { brand,type RoutineColor } from './tokens';

/** Semantic heading. Context supplies explicit tone for a heading on colored surfaces. */
export function Heading({children,size=28,color=brand.primary,testID,center=false,lineHeight=1.3,bold=true,level=1,programmaticFocus=false}:{
 children:ReactNode;size?:number;color?:RoutineColor|'color';testID?:string;center?:boolean;lineHeight?:number;bold?:boolean;level?:1|2|3|4|5|6;programmaticFocus?:boolean;
}){
 return <Text testID={testID} {...(isWeb?{role:'heading' as const,'aria-level':level,...(programmaticFocus?{tabIndex:-1 as const}:{})}:{accessibilityRole:'header' as const})} fontFamily="brand" fontSize={size} lineHeight={lineHeight}
  fontWeight={bold?'700':'400'} color={color} flexShrink={1} maxWidth="100%" textAlign={center?'center':'left'}>{children}</Text>;
}
