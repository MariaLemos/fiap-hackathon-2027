'use client';

import type { PropsWithChildren } from 'react';
import { WebNavigation } from './navigation';
import { useServerInsertedHTML } from 'next/navigation';
import { UIProvider, tamaguiConfig } from '@hackathon/ui';

export function AppProviders({ children }: PropsWithChildren) {
  useServerInsertedHTML(() => (
    <style id="tamagui-css" dangerouslySetInnerHTML={{ __html: tamaguiConfig.getCSS() }} />
  ));
  return <UIProvider><WebNavigation>{children}</WebNavigation></UIProvider>;
}
