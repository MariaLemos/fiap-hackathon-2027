'use client';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { flushSync } from 'react-dom';
import { WebNavigation } from './navigation';
import { useServerInsertedHTML } from 'next/navigation';
import { UIProvider, tamaguiConfig } from '@hackathon/ui';
import { FamilyAccessProvider,useFamilyAccess,createTimerStore,type TimerStore } from '@hackathon/presentation';
import { createFamilyAccessPort } from '@hackathon/infrastructure';
const scopeKey = 'crescedia.auth.tab.v1';
const scopePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function rotateScope(storage: Storage) {
  // A cloned tab may copy the previous tab's auth storage. Remove only our app's
  // old auth entries before creating an independent, signed-out namespace.
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (key?.startsWith('crescedia.auth.v1.')||key?.startsWith('crescedia.timer.v1.')) storage.removeItem(key);
  }
  const scope = crypto.randomUUID();
  storage.setItem(scopeKey, scope);
  return scope;
}
async function acquireTabScope(storage: Storage, cancelled: () => boolean): Promise<{ scope: string; release: () => void }> {
  let scope = storage.getItem(scopeKey);
  if (!scope || !scopePattern.test(scope)) scope = rotateScope(storage);
  // Modern browsers' Web Locks detect cloned sessionStorage namespaces. The
  // lock is held until this document unmounts/unloads, not during server render.
  // Without Web Locks, prefer a fresh page scope over sharing a duplicated tab's
  // copied identity. Reload on these older browsers requires login/re-pairing.
  if (!navigator.locks) return { scope: rotateScope(storage), release: () => {} };
  for (let attempt = 0; attempt < 2; attempt++) {
    const candidate = scope;
    const release = await new Promise<(() => void) | null>((resolve, reject) => {
      void navigator.locks.request('crescedia.auth.tab.' + candidate, { ifAvailable: true }, lock => {
        if (!lock || cancelled()) { resolve(null); return; }
        return new Promise<void>(unlock => resolve(unlock));
      }).catch(reject);
    });
    if (release) return { scope: candidate, release };
    if (cancelled()) throw new Error('Tab initialization cancelled');
    scope = rotateScope(storage);
  }
  throw new Error('Tab identity unavailable');
}
// A visibility transition does not relinquish this document's exclusive tab
// namespace. Revalidate it in the foreground; never reuse expired private data
// while a fresh context is being checked. The five-second freshness window
// matches the shared provider's periodic authorization revalidation.
function WebForegroundGuard({ children }: PropsWithChildren) {
  const { state, verifiedAt, verifiedAttempt, latestVerificationAttempt, refresh } = useFamilyAccess();
  const hadHidden = useRef(false);
  const [verificationFence, setVerificationFence] = useState<number>();
  const privateContext = state.status === 'ready' &&
    (state.context.kind === 'guardian' || state.context.kind === 'child');
  useEffect(() => {
    if (document.visibilityState !== 'visible') hadHidden.current = true;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') { hadHidden.current = true; return; }
      if (!hadHidden.current) return;
      hadHidden.current = false;
      const age = Date.now() - verifiedAt;
      const alreadyConcealed = verificationFence !== undefined && verifiedAttempt <= verificationFence;
      if (privateContext && (alreadyConcealed || age < 0 || age >= 5000)) {
        // Conceal expired private data before the browser paints the returned tab.
        // A request started before this return, even if its response arrives
        // afterward, cannot lift the fence. The sequence also handles clock changes.
        const fence = latestVerificationAttempt();
        flushSync(() => setVerificationFence(fence));
      } else setVerificationFence(undefined);
      // Active invalidation cancels an older in-flight refetch when data exists.
      // TanStack's own visibility handler also refetches; it deduplicates this request.
      if (state.status === 'ready') void refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [privateContext, verifiedAt, verifiedAttempt, verificationFence, latestVerificationAttempt, refresh, state.status]);
  const concealed = privateContext && verificationFence !== undefined && verifiedAttempt <= verificationFence;
  return <>
    {concealed && <div role="status" style={{ padding: 16 }}>Verificando acesso…</div>}
    <div style={{ display: concealed ? 'none' : 'contents' }}>{children}</div>
  </>;
}

export function AppProviders({ children }: PropsWithChildren) {
  const [port, setPort] = useState<ReturnType<typeof createFamilyAccessPort> | null>(null);
  const [timerStore,setTimerStore]=useState<TimerStore>();
  const [active, setActive] = useState(false);
  useEffect(() => {
    // Tab-scoped session survives reload, not tab closure. No server-side session or generic persisted cache.
    let cancelled = false;
    let documentAlive = true;
    let release = () => {};
    void (async () => {
      try {
        const storage = window.sessionStorage;
        const claim = await acquireTabScope(storage, () => cancelled || !documentAlive);
        if (cancelled || !documentAlive) { claim.release(); return; }
        release = claim.release;
        setTimerStore(createTimerStore({getItem:key=>storage.getItem(key),setItem:(key,value)=>storage.setItem(key,value),removeItem:key=>storage.removeItem(key)},'crescedia.timer.v1.'+claim.scope));
        setPort(createFamilyAccessPort(process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
          { getItem: key => storage.getItem(key), setItem: (key, value) => storage.setItem(key,value),
            removeItem: key => storage.removeItem(key) }, claim.scope));
        setActive(true);
      } catch {
        // No generic/shared namespace fallback when the tab cannot establish one.
        if (!cancelled && documentAlive) { setPort(createFamilyAccessPort(undefined, undefined)); setActive(true); }
      }
    })();
    // A document restored from BFCache must acquire ownership again before access.
    const beforePageHide = () => { documentAlive = false; flushSync(() => setActive(false)); };
    const restoredPage = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload(); };
    window.addEventListener('pagehide', beforePageHide);
    window.addEventListener('pageshow', restoredPage);
    return () => { cancelled = true; release();
      window.removeEventListener('pagehide', beforePageHide); window.removeEventListener('pageshow', restoredPage); };
  }, []);
  useServerInsertedHTML(() => (
    <style id="tamagui-css" dangerouslySetInnerHTML={{ __html: tamaguiConfig.getCSS() }} />
  ));
  return <UIProvider><WebNavigation><FamilyAccessProvider port={port} deviceLabel="Navegador" active={active} timerStore={timerStore}><WebForegroundGuard>{children}</WebForegroundGuard></FamilyAccessProvider></WebNavigation></UIProvider>;
}
