import type { PropsWithChildren } from 'react';
import { TamaguiProvider } from 'tamagui';
import { tamaguiConfig } from './config';

export function UIProvider({ children }: PropsWithChildren) {
  return (
    <TamaguiProvider config={tamaguiConfig} defaultTheme="light">
      {children}
    </TamaguiProvider>
  );
}
