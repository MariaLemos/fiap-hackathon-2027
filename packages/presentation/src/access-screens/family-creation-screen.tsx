'use client';
import { useMutation } from '@tanstack/react-query';
import type { AccessContext,CreateFamilyInput } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { FamilyCreationView } from '../family-access-views';
import { useFamilyCreationForm } from '../family-access-forms';
import { unavailable } from './access-screen-result';
export function FamilyCreationScreen() {
  const { port, refresh, signOut } = useFamilyAccess();
  const { logo, push } = useAppNavigation();
  const mutation = useMutation({ mutationFn: (input: CreateFamilyInput) =>
    port ? port.createFamily(input) : unavailable<AccessContext>(), gcTime: 0 });
  const form = useFamilyCreationForm({ execute: mutation.mutateAsync, onSuccess: () => { mutation.reset(); void refresh(); } });
  return <FamilyCreationView logo={logo} {...form} onInvite={() => push(routes.invite)} onSignOut={() => { void signOut(); }} />;
}
