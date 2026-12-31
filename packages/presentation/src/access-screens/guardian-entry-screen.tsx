'use client';
import { useState } from 'react';
import type { AccessContext } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { GuardianAccessView,GuardianConfirmationView } from '../family-access-views';
import { useGuardianAccessForm } from '../family-access-forms';
import { unavailable } from './access-screen-result';
export function GuardianEntryScreen({ mode }: { mode: 'login' | 'signup' }) {
  const { port } = useFamilyAccess();
  const navigation = useAppNavigation();
  const [confirmation, setConfirmation] = useState(false);
  // Credentials remain in the local RHF instance; never in mutation variables/cache.
  const form = useGuardianAccessForm<AccessContext | { confirmationRequired: true }>({
    execute: input => port ? mode === 'signup' ? port.signUpGuardian(input) : port.loginGuardian(input) : unavailable(),
    onSuccess: data => {
      if ('confirmationRequired' in data && data.confirmationRequired) setConfirmation(true);
      // The route boundary acts after context revalidation, not a guessed login result.
    },
  });
  if (confirmation) return <GuardianConfirmationView logo={navigation.logo} onBackToLogin={() => navigation.replace(routes.login)} />;
  return <GuardianAccessView logo={navigation.logo} mode={mode} {...form}
    onSwitchMode={() => navigation.replace(mode === 'signup' ? routes.login : routes.signup)}
    onInvite={() => navigation.push(routes.invite)}
    onCancel={() => navigation.replace(routes.home)} />;
}
