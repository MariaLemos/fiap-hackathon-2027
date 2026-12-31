'use client';
import { AccessAction,Feedback,ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { useContextFromScope } from './use-context-from-scope';
import { PairingForChild } from './pairing-for-child';
export function PairingAuthorizationScreen({ childId }: { childId: unknown }) {
  const context = useContextFromScope();
  const { epoch } = useFamilyAccess();
  const navigation = useAppNavigation();
  if (context?.kind !== 'guardian') return null;
  // Never request a child absent from the verified context.
  const family = typeof childId === 'string' && context.families.find(item => item.children.some(child => child.id === childId));
  const child = family ? family.children.find(item => item.id === childId) : undefined;
  if (!family || !child) return <ScreenFrame logo={navigation.logo}>
    <Feedback state="error" /><AccessAction secondary onPress={() => navigation.replace(routes.family)}>Voltar para família</AccessAction>
  </ScreenFrame>;
  return <PairingForChild key={`${epoch}:${child.id}`} child={child} family={family} />;
}
