'use client';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { WebNavigation } from './navigation';
import { useServerInsertedHTML } from 'next/navigation';
import { UIProvider, tamaguiConfig } from '@hackathon/ui';
import { FamilyAccessProvider } from '@hackathon/presentation';
import { createFamilyAccessPort } from '@hackathon/infrastructure';
export function AppProviders({ children }: PropsWithChildren) {
  const instance = useRef<ReturnType<typeof createFamilyAccessPort> | null>(null);
  const [port, setPort] = useState<ReturnType<typeof createFamilyAccessPort> | null>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    // Tab-scoped session survives reload, not tab closure. No server-side session or generic persisted cache.
    if (!instance.current) instance.current = createFamilyAccessPort(
      process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { getItem: key => window.sessionStorage.getItem(key),
        setItem: (key, value) => window.sessionStorage.setItem(key, value),
        removeItem: key => window.sessionStorage.removeItem(key) },
    );
    setPort(instance.current);
    const updateVisibility = () => setActive(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);
  useServerInsertedHTML(() => (
    <style id="tamagui-css" dangerouslySetInnerHTML={{ __html: tamaguiConfig.getCSS() }} />
  ));
  return <UIProvider><WebNavigation><FamilyAccessProvider port={port} deviceLabel="Navegador" active={active}>{children}</FamilyAccessProvider></WebNavigation></UIProvider>;
}
