import type { PropsWithChildren,ReactNode } from 'react';
import { ScrollView,YStack,XStack } from 'tamagui';
import { BrandCanvas } from './brand-canvas';

export function ScreenFrame({ logo, navigation, children }: PropsWithChildren<{ logo: ReactNode; navigation?: ReactNode }>) {
  return <BrandCanvas><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
    <YStack width="100%" maxWidth={960} alignSelf="center" padding={20} gap={24}>
      <XStack gap={16} alignItems="center" flexWrap="wrap">{logo}{navigation}</XStack>
      {children}
    </YStack>
  </ScrollView></BrandCanvas>;
}
