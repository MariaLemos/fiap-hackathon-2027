import type { ReactNode } from 'react';
import { YStack } from 'tamagui';
import { BrandBackdrop } from './brand-backdrop';

/** One common canvas for every app route; keeps motif anchored to the viewport. */
export function BrandCanvas({children,quiet=false}:{children:ReactNode;quiet?:boolean}) {
 return <YStack flex={1} width="100%" position="relative" backgroundColor="#FBF9FF">
  <BrandBackdrop quiet={quiet}/>
  {children}
 </YStack>;
}
