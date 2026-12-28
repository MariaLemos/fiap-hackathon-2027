import { useFocusEffect, useIsFocused, useNavigation } from 'expo-router';
import { useCallback, useReducer, type PropsWithChildren } from 'react';
import { AccessRouteBoundary, type AccessRouteKind } from '@hackathon/presentation';
/** Expo stack keeps background routes mounted; only the focused route may redirect. */
export function MobileAccessRoute({ route, children }: PropsWithChildren<{ route: AccessRouteKind }>) {
  const focused = useIsFocused();
  const navigation = useNavigation();
  // A native transition may render the scene before the focus event arrives.
  // Re-evaluate any pending guard after actual focus; rendering itself is role-based.
  const [, focusEvent] = useReducer((count: number) => count + 1, 0);
  useFocusEffect(useCallback(() => { focusEvent(); }, []));
  return <AccessRouteBoundary route={route} focused={focused} isCurrent={() => navigation.isFocused()}>{children}</AccessRouteBoundary>;
}
