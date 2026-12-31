import type { PropsWithChildren } from 'react';
import { Heading } from './heading';
import { BodyText } from './body-text';

export function BrandText({children,title=false,size}:PropsWithChildren<{title?:boolean;size?:number}>){
 return title?<Heading size={size}>{children}</Heading>:<BodyText size={size}>{children}</BodyText>;
}
