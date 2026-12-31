import type { PropsWithChildren } from 'react';
import { YStack } from 'tamagui';

export function GridItem({ children }: PropsWithChildren) {
  return <YStack flexGrow={1} flexBasis={280} minWidth={0} maxWidth="100%">{children}</YStack>;
}
