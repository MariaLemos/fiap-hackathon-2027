import type { PropsWithChildren } from 'react';
import { Heading } from './heading';
import { BodyText } from './body-text';

export function BrandText({children,title=false,size,level=1}:PropsWithChildren<{title?:boolean;size?:number;level?:1|2|3|4|5|6}>){
 return title?<Heading size={size} level={level}>{children}</Heading>:<BodyText size={size}>{children}</BodyText>;
}
