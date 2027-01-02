'use client';
import { useCallback,useEffect,useMemo,useRef,useState,type PropsWithChildren } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { createFamilyAccessUseCases,createTaskDefinitionUseCases,createRoutineReadUseCases,createGuidedTaskUseCases,createTaskGroupUseCases,createTaskCompletionUseCases,createRewardUseCases,type RewardPort,type TaskCompletionPort,type TaskGroupPort,type GuidedTaskPort,type RoutineReadPort,type TaskDefinitionPort,type AccessContext,type AccessError,type FamilyAccessPort,type GuardianInvitePort } from '@hackathon/core';
import type { TimerStore } from '../execution-timer';
import type { GroupEditorMemory } from '../task-groups/editor-form';
import type { TaskEditorMemory } from '../tasks/task-editor-form';
import { restoreWeeklySelection,type WeeklySelectionMemory } from '../routine/weekly-selection-memory';
import { ScopeContext,type AccessScopeState } from './access-context';
import { isFreshAuthorization } from './authorization-freshness';
import { createRewardIntentMemory } from '../rewards/redeem-intent';
import { createRewardCreateMemory } from '../rewards/reward-create-intent';
class AccessFailure extends Error { constructor(readonly code: AccessError) { super(code); } }
const privateAuthorization=(context:AccessContext|null|undefined)=>context?.kind==='guardian'||context?.kind==='unbound-guardian'||context?.kind==='child';
type AccessSnapshot = { context: AccessContext|null; startedAt: number; receivedAt: number; attempt: number };
export function AccessScopeProvider({ children, port: rawPort, deviceLabel, active, timerStore, enforceAuthorizationFreshness }: PropsWithChildren<{
  port: FamilyAccessPort | null; deviceLabel: string; active: boolean; timerStore?:TimerStore; enforceAuthorizationFreshness:boolean;
}>) {
  const queryClient = useQueryClient();
  const port = useMemo(() => rawPort ? createFamilyAccessUseCases(rawPort) : null, [rawPort]);
  const guardianInvites=rawPort && 'listGuardianInvites' in rawPort ? rawPort as FamilyAccessPort & GuardianInvitePort : undefined;
  const taskDefinitions = useMemo(() => rawPort && 'listTaskDefinitions' in rawPort ? createTaskDefinitionUseCases(rawPort as FamilyAccessPort & TaskDefinitionPort) : undefined, [rawPort]);
  const routineRead=useMemo(()=>rawPort&&'getMyDay' in rawPort?createRoutineReadUseCases(rawPort as FamilyAccessPort & RoutineReadPort):undefined,[rawPort]);
  const guidedTask=useMemo(()=>rawPort&&'getMyTask' in rawPort?createGuidedTaskUseCases(rawPort as FamilyAccessPort & GuidedTaskPort):undefined,[rawPort]);
  const taskGroups=useMemo(()=>rawPort&&'getMyChoices' in rawPort?createTaskGroupUseCases(rawPort as FamilyAccessPort & TaskGroupPort):undefined,[rawPort]);
  const taskCompletion=useMemo(()=>rawPort&&'submitMyTask' in rawPort&&'approveTask' in rawPort&&'completeForChild' in rawPort&&'getPointsWallet' in rawPort&&'getPointsHistory' in rawPort?createTaskCompletionUseCases(rawPort as FamilyAccessPort & TaskCompletionPort):undefined,[rawPort]);
  const rewards=useMemo(()=>rawPort&&['listRewards','saveReward','archiveReward','listRewardRedemptions','redeemReward','fulfillReward'].every(key=>typeof (rawPort as unknown as Record<string,unknown>)[key]==='function')?createRewardUseCases(rawPort as FamilyAccessPort & RewardPort):undefined,[rawPort]);
  const rewardIntentMemory=useMemo(()=>createRewardIntentMemory(),[]);
  const rewardCreateMemory=useMemo(()=>createRewardCreateMemory(),[]);
  const epochRef = useRef(0);
  // Only unsaved task form values; never persisted or rendered without current access.
  const taskEditorMemory = useRef<TaskEditorMemory | undefined>(undefined);
  const weeklySelectionMemory = useRef<WeeklySelectionMemory | undefined>(undefined);
  const groupEditorMemory = useRef<GroupEditorMemory | undefined>(undefined);
  const [epoch, setEpoch] = useState(0);
  const [rewardReadyEpoch,setRewardReadyEpoch]=useState(-1);
  const signOutBusy = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [leavingError, setLeavingError] = useState<AccessError>();
  const [deniedChildRoute, setDeniedChildRoute] = useState(false);
  const retireIdentity = useCallback((suspendRewards=false) => {
    const next = ++epochRef.current;
    taskEditorMemory.current = undefined;
    weeklySelectionMemory.current = undefined;
    groupEditorMemory.current = undefined;
    if(suspendRewards){
      rewardIntentMemory.suspendIdentity(next);
      rewardCreateMemory.suspendIdentity(next);
    }else{
      rewardIntentMemory.retireIdentity(next);
      rewardCreateMemory.retireIdentity(next);
    }
    setDeniedChildRoute(false);
    // A new scope cannot observe delayed queries from the retired identity.
    void queryClient.cancelQueries();
    queryClient.clear();
    setEpoch(next);
  }, [queryClient,rewardIntentMemory,rewardCreateMemory]);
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
    if (!active && wasActive.current) retireIdentity(true);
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
  useEffect(() => {
    const draft=groupEditorMemory.current;
    if (!draft) return;
    if (!active || !port || !taskGroups || draft.ownerPort!==taskGroups || draft.epoch!==epoch || leaving || leavingError ||
        (state.status==='error' && state.error!=='unavailable') ||
        (state.status==='ready' && (state.context.kind!=='guardian' ||
         state.context.profile.id!==draft.profileId || !state.context.families.some(f=>f.id===draft.familyId)))) {
      groupEditorMemory.current=undefined;
    }
  }, [active,port,taskGroups,epoch,leaving,leavingError,state]);
  useEffect(() => {
    const remembered=weeklySelectionMemory.current;
    if(!remembered)return;
    if(!active||!port||remembered.ownerPort!==port||remembered.epoch!==epoch||leaving||leavingError||
       (state.status==='error'&&state.error!=='unavailable')||
       (state.status==='ready'&&(state.context.kind!=='guardian'||
        !restoreWeeklySelection(remembered,port,epoch,state.context.profile.id,state.context.families).familyId))){
      weeklySelectionMemory.current=undefined;
    }
  },[active,port,epoch,leaving,leavingError,state]);
  useEffect(()=>{
    if(state.status==='ready'&&state.context.kind==='guardian'&&rewards){
      const {profile,families}=state.context;
      rewardCreateMemory.reconcile({port:rewards,epoch,profileId:profile.id,familyIds:families.map(f=>f.id)});
      rewardIntentMemory.reconcile({port:rewards,epoch,profileId:profile.id,role:'guardian',
        scopes:families.map(f=>({familyId:f.id,childIds:f.children.map(c=>c.id)}))});
      setRewardReadyEpoch(epoch);
    }else if(state.status==='ready'&&state.context.kind==='child'&&rewards){
      const {profile,family}=state.context;
      rewardIntentMemory.reconcile({port:rewards,epoch,profileId:profile.id,role:'child',
        scopes:[{familyId:family.id,childIds:[profile.id]}]});
      rewardCreateMemory.retireIdentity(epoch);
      setRewardReadyEpoch(epoch);
    }else if(!rewards||(state.status==='error'&&state.error!=='unavailable')||state.status==='ready'){
      rewardIntentMemory.retireIdentity(epoch);
      rewardCreateMemory.retireIdentity(epoch);
    }
  },[state,rewards,epoch,rewardIntentMemory,rewardCreateMemory]);
  const recover = useCallback(async () => {
    if (leavingError) await signOut(); else await refresh();
  }, [leavingError, signOut, refresh]);
  return <ScopeContext.Provider value={{ state, verifiedAt: query.data?.startedAt ?? 0, verifiedReceivedAt: query.data?.receivedAt ?? 0, verifiedAttempt: query.data?.attempt ?? 0, verifying:query.isFetching, latestVerificationAttempt, port, guardianInvites, taskDefinitions, routineRead, guidedTask, taskGroups, taskCompletion, rewards, timerStore, epoch, deviceLabel, active, refresh: recover, refreshForeground, signOut, taskEditorMemory, weeklySelectionMemory, groupEditorMemory, rewardIntentMemory:rewardReadyEpoch===epoch&&state.status==='ready'?rewardIntentMemory:undefined, rewardCreateMemory:rewardReadyEpoch===epoch&&state.status==='ready'?rewardCreateMemory:undefined, deniedChildRoute, setDeniedChildRoute }}>
    {children}
  </ScopeContext.Provider>;
}
