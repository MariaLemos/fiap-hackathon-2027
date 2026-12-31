'use client';
import { useState } from 'react';
import type { AccessContext } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { ChildPairingView,ChildSessionBlockedView } from '../family-access-views';
import { useChildPairingForm } from '../family-access-forms';
import { useContextFromScope } from './use-context-from-scope';
import { unavailable } from './access-screen-result';
export function ChildPairingScreen() {
  const context = useContextFromScope();
  const { port, deviceLabel, signOut } = useFamilyAccess();
  const navigation = useAppNavigation();
  const [showFormAfterRevocation, setShowForm] = useState(false);
  const form = useChildPairingForm({
    execute: input => port ? port.pairChildDevice({ ...input, deviceLabel }) : unavailable<AccessContext>(),
    onSuccess: () => { /* verified route context determines destination */ },
  });
  const cancel = async () => {
    if (context?.kind !== 'signed-out') await signOut();
    navigation.replace(routes.home);
  };
  if (context?.kind === 'revoked' && !showFormAfterRevocation) return <ChildSessionBlockedView logo={navigation.logo}
    reason="revoked" onPairAgain={() => setShowForm(true)} onCancel={() => { void cancel(); }} />;
  return <ChildPairingView logo={navigation.logo} {...form} onCancel={() => { void cancel(); }} />;
}
