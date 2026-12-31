'use client';
import type { PropsWithChildren } from 'react';
import { ScreenFrame,AccessPanel } from '@hackathon/ui';
import type { Frame } from './access-view-types';
export function FrameLayout({ logo, children, wide=false }: PropsWithChildren<Frame & {wide?:boolean}>) {
  return <ScreenFrame logo={logo}><AccessPanel wide={wide}>{children}</AccessPanel></ScreenFrame>;
}

