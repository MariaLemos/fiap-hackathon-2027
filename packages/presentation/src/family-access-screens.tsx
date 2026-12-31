'use client';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccessContext, AccessError, ChildSummary, CreateChildInput, CreateFamilyInput, DeviceSummary, FamilySummary, PairingCode, Result } from '@hackathon/core';
import { AccessAction, BrandText, Feedback, ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { useAppNavigation, routes } from './navigation';
import { GuardianAccessView, GuardianConfirmationView, FamilyCreationView, FamilyOverviewView, PairingAuthorizationView, ChildPairingView, ChildSessionBlockedView } from './family-access-views';
import { FamilyTodayPreview } from './family-today-preview';
import { useGuardianAccessForm, useFamilyCreationForm, useChildCreationForm, useChildPairingForm } from './family-access-forms';
const unavailable = <T,>(): Promise<Result<T>> => Promise.resolve({ ok: false, error: 'unavailable' });
const useContextFromScope = () => {
  const { state } = useFamilyAccess();
  return state.status === 'ready' ? state.context : null;
};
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
function FamilyCreationScreen() {
  const { port, refresh, signOut } = useFamilyAccess();
  const { logo, push } = useAppNavigation();
  const mutation = useMutation({ mutationFn: (input: CreateFamilyInput) =>
    port ? port.createFamily(input) : unavailable<AccessContext>(), gcTime: 0 });
  const form = useFamilyCreationForm({ execute: mutation.mutateAsync, onSuccess: () => { mutation.reset(); void refresh(); } });
  return <FamilyCreationView logo={logo} {...form} onInvite={() => push(routes.invite)} onSignOut={() => { void signOut(); }} />;
}
function FamilyForGuardian({ family, guardianName, onChooseFamily }: {
  family: FamilySummary; guardianName: string; onChooseFamily?: () => void;
}) {
  const { port, refresh, signOut } = useFamilyAccess();
  const navigation = useAppNavigation();
  const [childFormOpen,setChildFormOpen]=useState(false);
  const mutation = useMutation({ mutationFn: (input: Pick<CreateChildInput,"displayName"|"avatarKey">) =>
    port ? port.createChild({ familyId: family.id, ...input }) : unavailable<ChildSummary>(), gcTime: 0 });
  const form = useChildCreationForm({ execute: mutation.mutateAsync, onSuccess: () => { mutation.reset();setChildFormOpen(false); void refresh(); } });
  return <FamilyOverviewView logo={navigation.compactLogo??navigation.logo} familyName={family.name} guardianName={guardianName} children={family.children}
    {...form} childFormOpen={childFormOpen} onOpenChildForm={()=>setChildFormOpen(true)} onCancelChildForm={()=>{if(!form.pending){form.resetForm();setChildFormOpen(false);}}} onOpenPairing={id => navigation.push(routes.pairing(id))} onSignOut={() => { void signOut(); }}
    todayPreview={<FamilyTodayPreview familyId={family.id}/>} onChooseFamily={onChooseFamily} onWeek={()=>navigation.push(routes.week)} onSettings={() => navigation.push(routes.settings)} />;
}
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
function displayInstant(value: string, timezone: string) {
  try {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return 'Horário indisponível';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: timezone }).format(date);
  } catch { return 'Horário indisponível'; }
}
function PairingForChild({ child, family }: { child: ChildSummary; family: FamilySummary }) {
  const { port, epoch } = useFamilyAccess();
  const navigation = useAppNavigation();
  const queryClient = useQueryClient();
  const queryKey = ['family-access-devices', epoch, child.id] as const;
  const devices = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await (port ? port.listChildDevices({ childId: child.id }) : unavailable<DeviceSummary[]>());
      if (!result.ok) throw new Error(result.error);
      return result.data;
    }, gcTime: 0, staleTime: 0,
  });
  const [code, setCode] = useState<PairingCode>();
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState(false);
  const [errorCode, setError] = useState<AccessError>();
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!code) return;
    const remaining = Date.parse(code.expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) { setCode(undefined); return; }
    const timer = setTimeout(() => setCode(undefined), remaining);
    return () => clearTimeout(timer);
  }, [code]);
  async function perform<T>(operation: () => Promise<Result<T>>, success: (value: T) => void) {
    if (!port || busy.current) return;
    busy.current = true; setPending(true); setError(undefined);
    try {
      const result = await operation();
      if (mounted.current) {
        if (result.ok) success(result.data); else setError(result.error);
      }
    } catch { if (mounted.current) setError('unavailable'); }
    finally { busy.current = false; if (mounted.current) setPending(false); }
  }
  const visibleDevices = devices.isSuccess ? devices.data : [];
  const displayDevices = visibleDevices.map(device => ({
    id: device.id, label: device.label ?? 'Aparelho sem nome', createdAtLabel: displayInstant(device.createdAt, family.timezone),
    revokedAtLabel: device.revokedAt ? displayInstant(device.revokedAt, family.timezone) : null,
  }));
  // Temporary code is never held in QueryClient or persistent storage.
  return <PairingAuthorizationView logo={navigation.logo} childName={child.displayName}
    code={code ? { id: code.id, code: code.code, expiresAtLabel: displayInstant(code.expiresAt, family.timezone) } : undefined}
    devices={displayDevices} devicesState={devices.isError ? 'error' : devices.isPending ? 'loading' : 'ready'}
    devicesRefreshing={devices.isFetching} onRefreshDevices={() => { void devices.refetch(); }}
    onRetryDevices={() => { void devices.refetch(); }} selectedAccessId={selected} pending={pending} errorCode={errorCode}
    onGenerate={() => { if(port) void perform(() => port.generatePairingCode({ childId: child.id }), setCode); }}
    onRevokeCode={codeId => { if(port) void perform(() => port.revokePairingCode({ codeId }), () => setCode(undefined)); }}
    onSelectDevice={setSelected}
    onConfirmRevocation={accessId => { if(port) void perform(() => port.revokeProfileAccess({ accessId }), () => {
      setSelected(undefined); void queryClient.invalidateQueries({ queryKey, exact: true });
    }); }}
    onCancelRevocation={() => setSelected(undefined)} onBack={() => navigation.replace(routes.family)} />;
}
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
