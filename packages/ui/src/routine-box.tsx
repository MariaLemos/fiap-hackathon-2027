import type { ReactNode } from 'react';
import { brand,type RoutineColor } from './tokens';
import { Card } from './card';

export function RoutineBox({children,testID,fill=brand.surface,outlined=true,padding=12,stretch=false}:{
 children:ReactNode;testID?:string;fill?:RoutineColor;outlined?:boolean;padding?:number;stretch?:boolean;
}){
 return <Card testID={testID} fill={fill} outlined={outlined} padding={padding} stretch={stretch} radius={16} gap={8}>{children}</Card>;
}
