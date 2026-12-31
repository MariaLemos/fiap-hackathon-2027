import type { PropsWithChildren } from 'react';
import { YStack } from 'tamagui';

export function AccessPanel({ children, wide=false }: PropsWithChildren<{wide?:boolean}>) {
  return <YStack width="100%" maxWidth={wide?900:560} alignSelf="center" gap={16} minWidth={0}>
    {children}
  </YStack>;
}
