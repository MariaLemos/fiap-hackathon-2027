'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFamilyAccessUseCases, createTaskDefinitionUseCases, createRoutineReadUseCases, createGuidedTaskUseCases, type GuidedTaskPort, type RoutineReadPort, type TaskDefinitionPort, type AccessContext, type AccessError, type FamilyAccessPort, type GuardianInvitePort } from '@hackathon/core';
import { BrandText, Feedback, ScreenFrame, Surface, AccessAction } from '@hackathon/ui';
import { routes, useAppNavigation, type AppRoute } from './navigation';
import type { TimerStore } from './execution-timer';
import type { TaskEditorMemory } from './task-definition-screen';

class AccessFailure extends Error { constructor(readonly code: AccessError) { super(code); } }
export type AccessScopeState =
  | { status: 'checking' }
  | { status: 'error'; error: AccessError }
  | { status: 'ready'; context: AccessContext };
export const authorizationFreshnessMs=5000;
export function isFreshAuthorization(startedAt:number,receivedAt:number,now:number){
  const transit=receivedAt-startedAt, age=now-startedAt;
  return startedAt>0&&transit>=0&&transit<authorizationFreshnessMs&&age>=transit&&age<authorizationFreshnessMs;
}
const privateAuthorization=(context:AccessContext|null|undefined)=>context?.kind==='guardian'||context?.kind==='unbound-guardian'||context?.kind==='child';
type AccessSnapshot = { context: AccessContext|null; startedAt: number; receivedAt: number; attempt: number };
type AccessScope = {
  /** Start time of the last successful authorization query, not its delivery. */
  verifiedAt: number;
  verifiedReceivedAt: number;
  verifiedAttempt: number;
  verifying: boolean;
  latestVerificationAttempt: () => number;
  state: AccessScopeState; port: FamilyAccessPort | null; guardianInvites?: GuardianInvitePort; taskDefinitions?: TaskDefinitionPort; routineRead?:RoutineReadPort; guidedTask?:GuidedTaskPort; timerStore?:TimerStore; epoch: number; deviceLabel: string; active: boolean;
  refresh: () => Promise<void>; refreshForeground: () => Promise<void>; signOut: () => Promise<void>;
  taskEditorMemory: { current: TaskEditorMemory | undefined };
  deniedChildRoute: boolean; setDeniedChildRoute: (denied: boolean) => void;
};
const ScopeContext = createContext<AccessScope | null>(null);

/** One QueryClient per app composition. Never cache credentials or raw sessions. */
export function FamilyAccessProvider({ children, port, deviceLabel, active = true, timerStore, enforceAuthorizationFreshness=false }: PropsWithChildren<{
  port: FamilyAccessPort | null; deviceLabel: string; active?: boolean; timerStore?:TimerStore; enforceAuthorizationFreshness?:boolean;
}>) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  return <QueryClientProvider client={client}>
    <AccessScopeProvider port={port} deviceLabel={deviceLabel} active={active} timerStore={timerStore} enforceAuthorizationFreshness={enforceAuthorizationFreshness}>{children}</AccessScopeProvider>
  </QueryClientProvider>;
}
function AccessScopeProvider({ children, port: rawPort, deviceLabel, active, timerStore, enforceAuthorizationFreshness }: PropsWithChildren<{
  port: FamilyAccessPort | null; deviceLabel: string; active: boolean; timerStore?:TimerStore; enforceAuthorizationFreshness:boolean;
}>) {
  const queryClient = useQueryClient();
  const port = useMemo(() => rawPort ? createFamilyAccessUseCases(rawPort) : null, [rawPort]);
  const guardianInvites=rawPort && 'listGuardianInvites' in rawPort ? rawPort as FamilyAccessPort & GuardianInvitePort : undefined;
  const taskDefinitions = useMemo(() => rawPort && 'listTaskDefinitions' in rawPort ? createTaskDefinitionUseCases(rawPort as FamilyAccessPort & TaskDefinitionPort) : undefined, [rawPort]);
  const routineRead=useMemo(()=>rawPort&&'getMyDay' in rawPort?createRoutineReadUseCases(rawPort as FamilyAccessPort & RoutineReadPort):undefined,[rawPort]);
  const guidedTask=useMemo(()=>rawPort&&'getMyTask' in rawPort?createGuidedTaskUseCases(rawPort as FamilyAccessPort & GuidedTaskPort):undefined,[rawPort]);
  const epochRef = useRef(0);
  // Only unsaved task form values; never persisted or rendered without current access.
  const taskEditorMemory = useRef<TaskEditorMemory | undefined>(undefined);
  const [epoch, setEpoch] = useState(0);
  const signOutBusy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [leavingError, setLeavingError] = useState<AccessError>();
  const [deniedChildRoute, setDeniedChildRoute] = useState(false);
  const retireIdentity = useCallback(() => {
    const next = ++epochRef.current;
    taskEditorMemory.current = undefined;
    setDeniedChildRoute(false);
    // A new scope cannot observe delayed queries from the retired identity.
    void queryClient.cancelQueries();
    queryClient.clear();
    setEpoch(next);
  }, [queryClient]);
  const retireSession=useCallback(()=>{void timerStore?.clear().catch(()=>{});retireIdentity();},[timerStore,retireIdentity]);
  useEffect(() => port?.subscribeIdentityChange(retireSession), [port, retireSession]);
  const verificationSequence = useRef(0);
  const latestVerificationAttempt = useCallback(() => verificationSequence.current, []);
  const query = useQuery({
    queryKey: ['family-access-context', epoch],
    enabled: Boolean(port) && active && !leaving,
    queryFn: async (): Promise<AccessSnapshot> => {
      if (!port) throw new AccessFailure('unavailable');
      const startedAt = Date.now(), attempt = ++verificationSequence.current;
      const result = await port.getContext();
      const receivedAt = Date.now();
      if (epoch !== epochRef.current) throw new AccessFailure('invalid_state');
      if (!result.ok) throw new AccessFailure(result.error);
      if(enforceAuthorizationFreshness&&privateAuthorization(result.data)&&!isFreshAuthorization(startedAt,receivedAt,receivedAt)){
        // An expired response cannot establish a private route, nor replace
        // a previously accepted identity/family with a newly stale snapshot.
        // Retain only the prior same-epoch private context for draft mounting;
        // its fresh start/attempt is NOT reused, so the Web guard conceals it.
        const prior=queryClient.getQueryData<AccessSnapshot>(['family-access-context',epoch]);
        return { context:privateAuthorization(prior?.context)?prior?.context??null:null, startedAt, receivedAt, attempt };
      }
      return { context: result.data, startedAt, receivedAt, attempt };
    },
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
    // Active child access is revalidated with the server even if its token is valid.
    refetchInterval: query => active && (query.state.data?.context?.kind === 'child' || query.state.data?.context?.kind === 'guardian') ? 5000 : false,
    refetchIntervalInBackground: false,
  });
  // Native connectivity events are not available without an additional dependency.
  // Recover initial unavailable context in the foreground, without restoring cached
  // identity, indefinitely polling, or hiding the explicit retry/error feedback.
  const recovery = useRef({ epoch, attempts: 0 });
  useEffect(() => {
    if (recovery.current.epoch !== epoch || query.isSuccess) recovery.current = { epoch, attempts: 0 };
    if (!active || leaving || leavingError || !port || deviceLabel === 'Navegador' ||
        !query.isError || query.isFetching || query.data ||
        !(query.error instanceof AccessFailure) || query.error.code !== 'unavailable' ||
        recovery.current.attempts >= 3) return;
    const timer = setTimeout(() => {
      if (epoch !== epochRef.current) return;
      recovery.current.attempts++;
      void query.refetch();
    }, 2000 * 2 ** recovery.current.attempts);
    return () => clearTimeout(timer);
  }, [active, leaving, leavingError, port, deviceLabel, epoch, query.isSuccess, query.isError,
    query.isFetching, query.data, query.error, query.refetch]);
  const refresh = useCallback(async () => {
    if (!port || leaving) return;
    await queryClient.invalidateQueries({ queryKey: ['family-access-context', epochRef.current], exact: true });
  }, [port, leaving, queryClient]);
  // Invalidation alone deduplicates an in-flight query with no cached data.
  // On a visibility return, explicitly cancel that attempt before starting
  // authorization again; an uncancellable transport may finish, but its
  // canceled Query retryer cannot publish that obsolete snapshot.
  const refreshForeground = useCallback(async () => {
    if (!port || !active || leaving || leavingError) return;
    const currentEpoch=epochRef.current;
    const queryKey=['family-access-context',currentEpoch] as const;
    await queryClient.cancelQueries({ queryKey, exact:true });
    if (currentEpoch!==epochRef.current) return;
    await queryClient.invalidateQueries({ queryKey, exact:true });
  }, [port, active, leaving, leavingError, queryClient]);
  const wasActive = useRef(active);
  useEffect(() => {
    if (!active && wasActive.current) retireIdentity();
    if (active && !wasActive.current && port) void refresh();
    wasActive.current = active;
  }, [active, port, refresh, retireIdentity]);
  const signOut = useCallback(async () => {
    if (!port || signOutBusy.current) return;
    signOutBusy.current = true; setLeavingError(undefined); setLeaving(true); retireSession();
    try {
      const result = await port.signOut();
      if (!result.ok) setLeavingError(result.error);
    } catch { setLeavingError('unavailable'); }
    finally { signOutBusy.current = false; setLeaving(false); retireSession(); }
  }, [port, retireSession]);
  const state: AccessScopeState = !port || leaving || !active ? { status: 'checking' }
    : leavingError ? { status: 'error', error: leavingError }
    : query.isError ? { status: 'error', error: query.error instanceof AccessFailure ? query.error.code : 'unavailable' }
    : query.data?.context ? { status: 'ready', context: query.data.context }
    : query.data ? { status:'error', error:'unavailable' } : { status: 'checking' };
  const verifiedKind=state.status==='ready'?state.context.kind:undefined;
  const verifiedChild=state.status==='ready'&&state.context.kind==='child'?state.context:undefined;
  const verifiedProfileId=verifiedChild?.profile.id,verifiedFamilyId=verifiedChild?.family.id;
  useEffect(()=>{
    if(verifiedKind==='child'&&verifiedProfileId&&verifiedFamilyId)void timerStore?.retainOwner({profileId:verifiedProfileId,familyId:verifiedFamilyId}).catch(()=>{});
    else if(verifiedKind&&verifiedKind!=='child')void timerStore?.clear().catch(()=>{});
  },[verifiedKind,verifiedProfileId,verifiedFamilyId,timerStore]);
  useEffect(() => {
    const draft = taskEditorMemory.current;
    if (!draft) return;
    if (!active || draft.epoch !== epoch || leaving || leavingError ||
        (state.status === 'error' && state.error !== 'unavailable') ||
        (state.status === 'ready' && (state.context.kind !== 'guardian' ||
          state.context.profile.id !== draft.profileId || !state.context.families.some(f => f.id === draft.familyId)))) {
      taskEditorMemory.current = undefined;
    }
  }, [active, epoch, leaving, leavingError, state]);
  const recover = useCallback(async () => {
    if (leavingError) await signOut(); else await refresh();
  }, [leavingError, signOut, refresh]);
  return <ScopeContext.Provider value={{ state, verifiedAt: query.data?.startedAt ?? 0, verifiedReceivedAt: query.data?.receivedAt ?? 0, verifiedAttempt: query.data?.attempt ?? 0, verifying:query.isFetching, latestVerificationAttempt, port, guardianInvites, taskDefinitions, routineRead, guidedTask, timerStore, epoch, deviceLabel, active, refresh: recover, refreshForeground, signOut, taskEditorMemory, deniedChildRoute, setDeniedChildRoute }}>
    {children}
  </ScopeContext.Provider>;
}
export function useFamilyAccess() {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error('FamilyAccessProvider ausente');
  return scope;
}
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
function AccessFeedback({ error, retry, signOut }: { error?: AccessError; retry: () => void; signOut?: () => void }) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo}><Feedback state={error ? 'error' : 'loading'} retry={retry} />
    {error && <Surface><BrandText>Não foi possível verificar o acesso com segurança.</BrandText>
      {signOut && <AccessAction secondary onPress={signOut}>Encerrar acesso neste aparelho</AccessAction>}
    </Surface>}</ScreenFrame>;
}
/** Each app declares the policy at its route entry. Public forms may survive
 * transition checking; protected views cannot retain old scope data. */
export function AccessRouteBoundary({ route, children, focused = true, isCurrent }: PropsWithChildren<{
  route: AccessRouteKind; focused?: boolean; isCurrent?: () => boolean;
}>) {
  const { state, refresh, signOut, port, active, setDeniedChildRoute } = useFamilyAccess();
  const navigation = useAppNavigation();
  const allowedBefore = useRef(false);
  const redirecting = useRef<AppRoute | null>(null);
  const destination = state.status === 'ready' ? accessDestination(route, state.context) : undefined;
  const allowed = destination === null;
  const publicEntry = route === 'guardian-entry' || route === 'child-entry' || route === 'invite-entry';
  useEffect(() => {
    if (!active) { allowedBefore.current = false; redirecting.current = null; }
    else if (allowed) { allowedBefore.current = true; redirecting.current = null; }
    else if (!focused || isCurrent?.() === false) { allowedBefore.current = false; redirecting.current = null; }
    else if (destination && redirecting.current !== destination) {
      allowedBefore.current = false; redirecting.current = destination;
      if (state.status === 'ready' && state.context.kind === 'child' &&
          (route === 'guardian' || route === 'family' || route === 'guardian-entry')) setDeniedChildRoute(true);
      navigation.replace(destination);
    }
  }, [active, focused, isCurrent, allowed, destination, navigation, route, state, setDeniedChildRoute]);
  // Authorization controls rendered content; native focus only gates redirect effects.
  // A scene may be rendered before the navigator reports focus. Do not leave an
  // authorized route blank during that transition. Mismatched role data is never rendered.
  if (allowed || (active && publicEntry && allowedBefore.current && !destination && port && state.status === 'checking')) return children;
  return <AccessFeedback error={state.status === 'error' ? state.error : undefined}
    retry={() => { void refresh(); }} signOut={port ? () => { void signOut(); } : undefined} />;
}
