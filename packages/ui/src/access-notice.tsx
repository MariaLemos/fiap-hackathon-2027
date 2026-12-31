import type { PropsWithChildren } from 'react';
import { YStack,Text,isWeb } from 'tamagui';
import { brand } from './tokens';

export function AccessNotice({ kind, children }: PropsWithChildren<{ kind: 'error' | 'info' | 'success' }>) {
  const background = kind === 'error' ? brand.errorSurface : kind === 'success' ? '#E8F6F0' : brand.lavender;
  return <YStack role={kind === 'error' ? 'alert' : 'status'} {...(isWeb?{'aria-live':'polite' as const}:{accessibilityLiveRegion:'polite' as const})}
    backgroundColor={background} borderRadius={16} padding={14} gap={8}>
    <Text fontFamily="brand" fontSize={16} lineHeight={1.5} color={brand.ink}>{children}</Text>
  </YStack>;
}
