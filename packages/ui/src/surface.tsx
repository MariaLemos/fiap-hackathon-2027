import type { PropsWithChildren } from 'react';
import { brand } from './tokens';
import { Card } from './card';

export function Surface({children,tone='neutral'}:PropsWithChildren<{tone?:'neutral'|'support'|'reward'|'attention'}>){
 const fill=({neutral:brand.surface,support:brand.surface,reward:brand.panelLavender,attention:brand.errorSurface} as const)[tone];
 return <Card fill={fill}>{children}</Card>;
}
