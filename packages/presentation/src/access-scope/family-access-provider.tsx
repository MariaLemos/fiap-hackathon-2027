'use client';
import { useState,type PropsWithChildren } from 'react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import type { FamilyAccessPort } from '@hackathon/core';
import type { TimerStore } from '../execution-timer';
import { AccessScopeProvider } from './access-scope-provider';
/** One QueryClient per app composition. Never cache credentials or raw sessions. */
export function FamilyAccessProvider({ children, port, deviceLabel, active = true, timerStore, enforceAuthorizationFreshness=false }: PropsWithChildren<{
  port: FamilyAccessPort | null; deviceLabel: string; active?: boolean; timerStore?:TimerStore; enforceAuthorizationFreshness?:boolean;
}>) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}>
    <AccessScopeProvider port={port} deviceLabel={deviceLabel} active={active} timerStore={timerStore} enforceAuthorizationFreshness={enforceAuthorizationFreshness}>{children}</AccessScopeProvider>
  </QueryClientProvider>;
}
