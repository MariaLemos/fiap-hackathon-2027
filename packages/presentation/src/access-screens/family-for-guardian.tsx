'use client';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { ChildSummary,CreateChildInput,FamilySummary } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { FamilyOverviewView } from '../family-access-views';
import { FamilyTodayPreview } from '../family-today-preview';
import { useChildCreationForm } from '../family-access-forms';
import { unavailable } from './access-screen-result';
export function FamilyForGuardian({ family, guardianName, onChooseFamily }: {
  family: FamilySummary; guardianName: string; onChooseFamily?: () => void;
}) {
  const { port, refresh, signOut, rewards } = useFamilyAccess();
  const navigation = useAppNavigation();
  const [childFormOpen,setChildFormOpen]=useState(false);
  const mutation = useMutation({ mutationFn: (input: Pick<CreateChildInput,"displayName"|"avatarKey">) =>
    port ? port.createChild({ familyId: family.id, ...input }) : unavailable<ChildSummary>(), gcTime: 0 });
  const form = useChildCreationForm({ execute: mutation.mutateAsync, onSuccess: () => { mutation.reset();setChildFormOpen(false); void refresh(); } });
  return <FamilyOverviewView logo={navigation.compactLogo??navigation.logo} familyName={family.name} guardianName={guardianName} children={family.children}
    {...form} childFormOpen={childFormOpen} onOpenChildForm={()=>setChildFormOpen(true)} onCancelChildForm={()=>{if(!form.pending){form.resetForm();setChildFormOpen(false);}}} onOpenPairing={id => navigation.push(routes.pairing(id))} onSignOut={() => { void signOut(); }}
    todayPreview={<FamilyTodayPreview familyId={family.id}/>} onChooseFamily={onChooseFamily} onWeek={()=>navigation.push(routes.week)} onRewards={rewards?()=>navigation.push(routes.guardianRewards):undefined} onSettings={() => navigation.push(routes.settings)} />;
}
