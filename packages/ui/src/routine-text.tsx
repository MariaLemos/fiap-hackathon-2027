import type { ReactNode } from 'react';
import { brand,type RoutineColor } from './tokens';
import { Heading } from './heading';
import { BodyText } from './body-text';

export function RoutineText({children,size=16,bold=false,color=brand.ink,heading=false,testID,center=false,level=2}:{
 children:ReactNode;size?:number;bold?:boolean;color?:RoutineColor;heading?:boolean;testID?:string;center?:boolean;level?:1|2|3|4|5|6;
}){
 const props={size,bold,color,testID,center,lineHeight:1.4};
 return heading?<Heading {...props} level={level}>{children}</Heading>:<BodyText {...props}>{children}</BodyText>;
}
