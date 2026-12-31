import type { AccessContext } from '@hackathon/core';
import { routes,type AppRoute } from '../navigation';
export type AccessRouteKind = 'home' | 'guardian-entry' | 'invite-entry' | 'family' | 'guardian' | 'child-entry' | 'child';
export function accessDestination(route: AccessRouteKind, context: AccessContext): AppRoute | null {
  switch (context.kind) {
    case 'guardian': return route === 'family' || route === 'guardian' || route === 'invite-entry' ? null : routes.family;
    case 'unbound-guardian': return route === 'family' || route === 'invite-entry' ? null : routes.family;
    case 'child': return route === 'child' ? null : routes.child;
    case 'unpaired-child':
    case 'revoked': return route === 'child-entry' || (context.kind === 'revoked' && route === 'invite-entry') ? null : routes.pair;
    case 'signed-out':
      if (route === 'home' || route === 'guardian-entry' || route === 'child-entry' || route === 'invite-entry') return null;
      return route === 'child' ? routes.pair : routes.login;
  }
}
