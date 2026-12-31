'use client';
import type { PropsWithChildren } from 'react';
import { ScreenFrame } from '@hackathon/ui';
import { useAppNavigation } from '../navigation';
export function Shell({ children }: PropsWithChildren) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo}>{children}</ScreenFrame>;
}
