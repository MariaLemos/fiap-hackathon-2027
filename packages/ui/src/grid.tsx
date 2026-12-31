import type { PropsWithChildren } from 'react';
import { XStack } from 'tamagui';

export function Grid({ children }: PropsWithChildren) {
  return <XStack gap={16} flexWrap="wrap">{children}</XStack>;
}
