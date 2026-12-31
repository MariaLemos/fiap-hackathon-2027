'use client';
import { useEffect,useRef,type PropsWithChildren } from 'react';
import { useAppNavigation,type AppRoute } from '../navigation';
import { useFamilyAccess } from './access-context';
import { accessDestination,type AccessRouteKind } from './access-destination';
import { AccessFeedback } from './access-feedback';
/** Each app declares the policy at its route entry. Public forms may survive
 * transition checking; protected views cannot retain old scope data. */
export function AccessRouteBoundary({ route, children, focused = true, isCurrent }: PropsWithChildren<{
  route: AccessRouteKind; focused?: boolean; isCurrent?: () => boolean;
}>) {
  const { state, refresh, signOut, port, active, setDeniedChildRoute } = useFamilyAccess();
  const navigation = useAppNavigation();
  const allowedBefore = useRef(false);
  const redirecting = useRef<AppRoute | null>(null);
  const destination = state.status === 'ready' ? accessDestination(route, state.context) : undefined;
  const allowed = destination === null;
  const publicEntry = route === 'guardian-entry' || route === 'child-entry' || route === 'invite-entry';
  useEffect(() => {
    if (!active) { allowedBefore.current = false; redirecting.current = null; }
    else if (allowed) { allowedBefore.current = true; redirecting.current = null; }
    else if (!focused || isCurrent?.() === false) { allowedBefore.current = false; redirecting.current = null; }
    else if (destination && redirecting.current !== destination) {
      allowedBefore.current = false; redirecting.current = destination;
      if (state.status === 'ready' && state.context.kind === 'child' &&
          (route === 'guardian' || route === 'family' || route === 'guardian-entry')) setDeniedChildRoute(true);
      navigation.replace(destination);
    }
  }, [active, focused, isCurrent, allowed, destination, navigation, route, state, setDeniedChildRoute]);
  // Authorization controls rendered content; native focus only gates redirect effects.
  // A scene may be rendered before the navigator reports focus. Do not leave an
  // authorized route blank during that transition. Mismatched role data is never rendered.
  if (allowed || (active && publicEntry && allowedBefore.current && !destination && port && state.status === 'checking')) return children;
  return <AccessFeedback error={state.status === 'error' ? state.error : undefined}
    retry={() => { void refresh(); }} signOut={port ? () => { void signOut(); } : undefined} />;
}
