'use client';
import { useState } from 'react';
import { AccessAction,BrandText,Feedback,ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation } from '../navigation';
import { useContextFromScope } from './use-context-from-scope';
import { FamilyCreationScreen } from './family-creation-screen';
import { FamilyForGuardian } from './family-for-guardian';
export function FamilyAccessScreen() {
  const context = useContextFromScope();
  const { signOut, epoch } = useFamilyAccess();
  const { logo } = useAppNavigation();
  const [selectedFamilyId, setSelectedFamily] = useState<string>();
  if (context?.kind === 'unbound-guardian') return <FamilyCreationScreen key={epoch} />;
  if (context?.kind !== 'guardian') return null;
  const selected = context.families.length === 1 ? context.families[0] : context.families.find(family => family.id === selectedFamilyId);
  if (!selected) return <ScreenFrame logo={logo}>
    <BrandText title>Suas famílias</BrandText>
    {context.families.length === 0 ? <Feedback state="empty" /> : context.families.map(family =>
      <AccessAction key={family.id} onPress={() => setSelectedFamily(family.id)}>{family.name}</AccessAction>)}
    <AccessAction secondary onPress={() => { void signOut(); }}>Sair da conta</AccessAction>
  </ScreenFrame>;
  return <FamilyForGuardian key={`${epoch}:${selected.id}`} family={selected} guardianName={context.profile.displayName}
    onChooseFamily={context.families.length > 1 ? () => setSelectedFamily(undefined) : undefined} />;
}
