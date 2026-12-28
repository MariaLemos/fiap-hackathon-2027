import { useIsFocused, useNavigation } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { AccessRouteBoundary, type AccessRouteKind } from '@hackathon/presentation';
/** Expo stack keeps background routes mounted; only the focused route may redirect. */
export function MobileAccessRoute({ route, children }: PropsWithChildren<{ route: AccessRouteKind }>) {
  const focused = useIsFocused();
  const navigation = useNavigation();
  return <AccessRouteBoundary route={route} focused={focused} isCurrent={() => navigation.isFocused()}>{children}</AccessRouteBoundary>;
}
