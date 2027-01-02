import { createClient } from '@supabase/supabase-js';
import { isChildAvatarKey, type ChildAvatarKey, type TaskGroupPort, type TaskCompletionPort, type RewardPort, type SchoolEventPort, type GuidedTaskPort, type RoutineReadPort, type TaskDefinitionPort, type AccessContext, type AccessError, type ChildSummary, type DeviceSummary, type FamilyAccessPort, type FamilySummary, type GuardianSummary, type PairingCode, type Result, type GuardianInvitePort, type GuardianInvitation, type GuardianCoordination } from '@hackathon/core';
import { resolveSupabaseConfig } from './supabase-config';
import { createTaskCompletionRpcPort, type TaskCompletionRpcArguments } from './task-completion-adapter';
import { createRewardRpcPort, type RewardRpcArguments } from './reward-adapter';
import { createSchoolEventRpcPort, type SchoolEventRpcArguments } from './school-event-adapter';
import { createTaskGroupRpcPort, type TaskGroupRpcArguments } from './task-group-adapter';
import { createGuidedRpcPort,type GuidedRpcArguments } from './guided-task-adapter';
import { createRoutineRpcPort, type RoutineRpcArguments } from './routine-read-adapter';
import { createTaskRpcPort, type TaskRpcArguments } from './task-definition-adapter';

// Declare the precise RPC surface consumed by this adapter. Returns remain unknown
// until the runtime DTO decoder confirms the wire envelope.
type AccessRpcArguments = TaskRpcArguments & RoutineRpcArguments & GuidedRpcArguments & TaskGroupRpcArguments & TaskCompletionRpcArguments & RewardRpcArguments & SchoolEventRpcArguments & {
  access_context: Record<string, never>;
  list_guardian_invites: {p_family_id:string};
  revoke_guardian_invitation: {p_family_id:string;p_invitation_id:string};
  revoke_guardian_membership: {p_family_id:string;p_membership_id:string};
  accept_guardian_invitation: {p_token:string;p_display_name:string};
  create_family: { p_name: string; p_guardian_name: string; p_timezone: string };
  create_child: { p_family_id: string; p_display_name: string; p_avatar_key?: ChildAvatarKey | null };
  generate_pairing_code: { p_child_id: string };
  pair_child_device: { p_code: string; p_device_label: string | null };
  list_child_devices: { p_child_id: string };
  revoke_profile_access: { p_access_id: string };
  revoke_pairing_code: { p_code_id: string };
};
type FamilyAccessDatabase = {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: { [Name in keyof AccessRpcArguments]: { Args: AccessRpcArguments[Name]; Returns: unknown } };
  };
};

export interface AuthSessionStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

const failure = <T>(error: AccessError = 'unavailable'): Result<T> => ({ ok: false, error });
const success = <T>(data: T): Result<T> => ({ ok: true, data });
const errors = new Set<AccessError>(['unauthorized','forbidden','validation_error','conflict','invalid_state',
  'invalid_code','rate_limited','unavailable','email_confirmation_required','insufficient_points']);
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string';
const nullableText = (value: unknown): value is string | null => value === null || text(value);
const id = (value: unknown): value is string => text(value) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const guardian = (o: unknown): o is GuardianSummary => object(o) && id(o.id) && text(o.displayName);
const child = (o: unknown): o is ChildSummary => object(o) && id(o.id) && text(o.displayName) && nullableText(o.avatarKey);
const family = (o: unknown): o is FamilySummary => object(o) && id(o.id) && text(o.name) && text(o.timezone)
  && Array.isArray(o.children) && o.children.every(child);
const context = (o: unknown): o is AccessContext => {
  if (!object(o)) return false;
  switch (o.kind) {
    case 'signed-out': case 'unbound-guardian': case 'unpaired-child': case 'revoked': return true;
    case 'guardian': return guardian(o.profile) && Array.isArray(o.families) && o.families.every(family);
    case 'child': return child(o.profile) && object(o.family) && id(o.family.id) && text(o.family.name);
    default: return false;
  }
};
const pairing = (o: unknown): o is PairingCode => object(o) && id(o.id) && text(o.code) && /^[0-9]{8}$/.test(o.code) && text(o.expiresAt);
const devices = (o: unknown): o is DeviceSummary[] => Array.isArray(o) && o.every(v => object(v) && id(v.id) &&
  nullableText(v.label) && text(v.createdAt) && nullableText(v.revokedAt));
const invite = (o: unknown): o is GuardianInvitation => object(o)&&id(o.id)&&text(o.email)&&text(o.createdAt)&&text(o.expiresAt)&&
  ['pending','accepted','revoked','expired'].includes(String(o.status))&&['pending','sent','failed'].includes(String(o.delivery));
const coordination = (o: unknown): o is GuardianCoordination => object(o)&&Array.isArray(o.invitations)&&o.invitations.every(invite)&&
  Array.isArray(o.members)&&o.members.every(m=>object(m)&&id(m.id)&&id(m.profileId)&&text(m.displayName)&&typeof m.isSelf==='boolean');
const nothing = (o: unknown): o is null => o === null;

function decode<T>(value: unknown, valid: (o: unknown) => o is T): Result<T> {
  if (!object(value)) return failure();
  if (value.ok === true && valid(value.data)) return success(value.data);
  if (value.ok === false && typeof value.error === 'string' && errors.has(value.error as AccessError)) return failure(value.error as AccessError);
  return failure();
}

function unavailablePort(): FamilyAccessPort & GuardianInvitePort & TaskDefinitionPort & RoutineReadPort & GuidedTaskPort & TaskGroupPort & TaskCompletionPort & RewardPort & SchoolEventPort {
  const unavailable = async () => failure<never>();
  return { signUpGuardian: unavailable, loginGuardian: unavailable, signOut: unavailable, getContext: unavailable,
    createFamily: unavailable, createChild: unavailable, generatePairingCode: unavailable, pairChildDevice: unavailable,
    listChildDevices: unavailable, revokeProfileAccess: unavailable, revokePairingCode: unavailable,
    listGuardianInvites: unavailable, issueGuardianInvite: unavailable, resendGuardianInvite: unavailable, revokeGuardianInvite: unavailable,
    revokeGuardianMembership: unavailable, acceptGuardianInvite: unavailable, subscribeIdentityChange: () => () => undefined, ...createTaskRpcPort(unavailable),...createRoutineRpcPort(unavailable),...createGuidedRpcPort(unavailable),...createTaskGroupRpcPort(unavailable),...createTaskCompletionRpcPort(unavailable),...createRewardRpcPort(unavailable),...createSchoolEventRpcPort(unavailable) };
}

/** Create exactly one instance per platform/session composition. Storage is explicitly injected.
 * No automatic generic storage fallback; no tokens emitted to the presentation layer.
 * Web callers provide a non-secret tab UUID as sessionScope: in SDK 2.121.0 the
 * storageKey names both storage and BroadcastChannel. Native uses the stable key.
 */
export function createFamilyAccessPort(url: string | undefined, publicKey: string | undefined,
  storage?: AuthSessionStorage, sessionScope?: string): FamilyAccessPort & GuardianInvitePort & TaskDefinitionPort & RoutineReadPort & GuidedTaskPort & TaskGroupPort & TaskCompletionPort & RewardPort & SchoolEventPort {
  const config = resolveSupabaseConfig(url, publicKey);
  if (!config.ok || (sessionScope !== undefined && !id(sessionScope))) return unavailablePort();
  const {url:validatedUrl,publishableKey:validatedKey}=config.config;
  const endpoint = new URL(validatedUrl);
  const storageKey = 'crescedia.auth.v1.' + endpoint.protocol.replace(':','') + '.' +
    endpoint.hostname.replace(/[^A-Za-z0-9_.-]/g,'_') + '.' + (endpoint.port || 'default') + (sessionScope ? '.' + sessionScope.toLowerCase() : '');
  let storageFailed = false;
  // Supabase may catch internal storage failures. Track them, fail closed, and never fall back.
  const checkedStorage = storage ? {
    async getItem(key: string) { try { return await storage.getItem(key); } catch { storageFailed=true; throw new Error('Session storage unavailable'); } },
    async setItem(key: string,value: string) { try { await storage.setItem(key,value); } catch { storageFailed=true; throw new Error('Session storage unavailable'); } },
    async removeItem(key: string) { try { await storage.removeItem(key); } catch { storageFailed=true; throw new Error('Session storage unavailable'); } },
  } : undefined;
  let client: ReturnType<typeof createClient<FamilyAccessDatabase>>;
  try {
    client = createClient<FamilyAccessDatabase>(validatedUrl, validatedKey, {
      auth: { storageKey, persistSession: !!checkedStorage, storage: checkedStorage, autoRefreshToken: false, detectSessionInUrl: false },
    });
  } catch { return unavailablePort(); }
  // Increment when a caller initiates a transition, preventing stale RPC results from repopulating the UI.
  let generation = 0;
  let blocked = false;
  let retainedRevoked = false;
  let transitioning = 0;
  let clearing = false;
  let pendingIdentityChange = false;
  let lastIdentity: string | null = null;
  let identityInitialized = false;
  let lastGuardianScope: string | null = null;
  const guardianScope=(value: AccessContext)=>value.kind==='guardian'?value.profile.id+':'+value.families.map(f=>f.id).sort().join(','):null;
  let transition: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();
  const flushIdentityChange = () => {
    if (!pendingIdentityChange || transitioning || clearing) return;
    pendingIdentityChange=false;
    for (const listener of listeners) {
      try { listener(); } catch { /* one subscriber cannot corrupt identity state */ }
    }
  };
  const identityChanged = () => { pendingIdentityChange=true; flushIdentityChange(); };
  const { data: subscription } = client.auth.onAuthStateChange((event, session) => {
    const identity=session?.user.id ?? null;
    if (event === 'INITIAL_SESSION') { lastIdentity=identity; identityInitialized=true; return; }
    if (event === 'SIGNED_OUT') {
      lastIdentity=null;
      identityInitialized=true;
      if (!transitioning && !clearing) { ++generation; identityChanged(); }
    } else if (event === 'SIGNED_IN' && identity && identity!==lastIdentity) {
      // SDK 2.121.0 emits the recovered SIGNED_IN before INITIAL_SESSION.
      // The first observed persisted identity is a baseline, not a switch.
      // Explicit mutations still notify via change()/identityChanged().
      const knownIdentity=identityInitialized;
      lastIdentity=identity;
      identityInitialized=true;
      if (knownIdentity && !transitioning && !clearing && !retainedRevoked) { ++generation; identityChanged(); }
    }
    // Explicit transitions notify only once after completion. Same-user refresh never clears forms/cache.
  });
  // Instance owner unsubscribes its listeners; SDK subscription is retained only for the instance lifecycle.
  void subscription;
  const safe = async <T>(action: () => Promise<Result<T>>): Promise<Result<T>> => {
    try { const result=await action(); return storageFailed ? failure() : result; } catch { return failure(); }
  };
  const change = <T>(action: () => Promise<Result<T>>): Promise<Result<T>> => {
    const start=++generation;
    transitioning++;
    const next=transition.then(() => safe<T>(async () => {
      if (start!==generation) return failure<T>('invalid_state');
      const result=await action();
      return start===generation ? result : failure<T>('invalid_state');
    })).finally(() => { transitioning--; flushIdentityChange(); });
    transition=next.then(() => undefined, () => undefined);
    return next;
  };
  async function rpc<Name extends keyof AccessRpcArguments,T>(name: Name, args: AccessRpcArguments[Name], valid: (o: unknown) => o is T): Promise<Result<T>> {
    if (retainedRevoked || blocked || storageFailed) return failure('unauthorized');
    const snapshot=generation;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    try {
      const { data,error,status }=await client.rpc(name,args).abortSignal(controller.signal);
      if (snapshot!==generation || blocked || storageFailed) return failure('invalid_state');
      if (error) return failure(status===401?'unauthorized':status===403?'forbidden':status===400?'validation_error':'unavailable');
      return decode(data, valid);
    } catch { return failure(); }
    finally { clearTimeout(timer); }
  }
  async function clearSession(): Promise<Result<null>> {
    blocked=true;
    clearing=true;
    try {
      const { error }=await client.auth.signOut({ scope:'local' });
      // Attempt explicit deletion even if remote logout failed.
      if (checkedStorage) await checkedStorage.removeItem(storageKey);
      if (storageFailed) return failure();
      if (error) {
        const {data,error: sessionError}=await client.auth.getSession();
        if (sessionError || data.session) return failure();
      }
      blocked=false;
      lastIdentity=null;
      lastGuardianScope=null;
      return success(null);
    } catch {
      try { if (checkedStorage) await checkedStorage.removeItem(storageKey); } catch { /* fail closed */ }
      return failure();
    } finally { clearing=false; }
  }
  let accountVerifierCount=0;
  // Optional metadata must not consume the presentation's 5s authorization window.
  // The public reader passes the same start through every generation retry.
  async function getContext(optionalLabelStartedAt=Date.now()): Promise<Result<AccessContext>> {
    if (retainedRevoked) return success<AccessContext>({kind:'revoked'});
    if (blocked) return failure('unauthorized');
    const snapshot=generation;
    const { data,error }=await client.auth.getSession();
    if (error || storageFailed) return failure();
    if (snapshot!==generation) return failure('invalid_state');
    // If getSession resolves before the SDK initial callback, its identity
    // also establishes the baseline; subsequent changes must still retire access.
    if(!identityInitialized){lastIdentity=data.session?.user.id??null;identityInitialized=true;}
    if (!data.session) return success<AccessContext>({kind:'signed-out'});
    const result=await rpc('access_context',{},context);
    if (result.ok && result.data.kind==='revoked') {
      // Retain only a non-sensitive marker; the credential and old data are removed.
      // QueryClient refetch after notification must not replace this with signed-out.
      retainedRevoked=true;
      if (!transitioning) ++generation;
      await clearSession();
      identityChanged();
    }
    if(result.ok && result.data.kind==='guardian') {
      const scope=guardianScope(result.data);
      const changed=lastGuardianScope!==null && lastGuardianScope!==scope;
      lastGuardianScope=scope;
      if(changed && !transitioning) { ++generation; identityChanged(); }
    }
    // The domain RPC establishes a live unbound guardian. Only then ask Auth
    // for its current own email, never trust the cached session user email.
    // The scratch client must not remove or replace the primary session.
    const optionalElapsed=Date.now()-optionalLabelStartedAt;
    const optionalBudget=optionalElapsed>=0?Math.min(3000,4000-optionalElapsed):0;
    if(optionalBudget>0&&result.ok&&result.data.kind==='unbound-guardian'&&text(data.session.access_token)&&id(data.session.user.id)){
      const accessToken=data.session.access_token,userId=data.session.user.id;
      const controller=new AbortController();
      let timer:ReturnType<typeof setTimeout>;
      const timeout=new Promise<null>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},optionalBudget);});
      let verifier:ReturnType<typeof createClient>|undefined;
      try{
        verifier=createClient(validatedUrl,validatedKey,{
        auth:{storageKey:storageKey+'.invite-account.'+(++accountVerifierCount),persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
        global:{fetch:(input,init)=>fetch(input,{...init,signal:controller.signal})}
        });
        const checked=await Promise.race([verifier.auth.getUser(accessToken),timeout]);
        if(snapshot!==generation||blocked||storageFailed||retainedRevoked)return failure('invalid_state');
        const user=checked?.data.user;
        if(checked&&!checked.error&&user?.id===userId&&user.is_anonymous===false&&text(user.email_confirmed_at)&&Number.isFinite(Date.parse(user.email_confirmed_at))&&
          text(user.email)&&user.email.length<=254&&/^[^\s@]+@[^\s@]+$/.test(user.email)){
          const latest=await Promise.race([client.auth.getSession(),timeout]);
          if(snapshot!==generation||blocked||storageFailed||retainedRevoked)return failure('invalid_state');
          if(latest&&!latest.error&&latest.data.session?.user.id===userId&&latest.data.session.access_token===accessToken)
            return success<AccessContext>({kind:'unbound-guardian',accountEmail:user.email});
        }
      }catch{if(snapshot!==generation||blocked||storageFailed||retainedRevoked)return failure('invalid_state');/* optional label fails closed */}
      finally{clearTimeout(timer!);controller.abort();try{if(verifier)void Promise.resolve(verifier.auth.dispose()).catch(()=>{});}catch{/* isolated verifier only */}}
    }
    return result.ok&&result.data.kind==='unbound-guardian'?success<AccessContext>({kind:'unbound-guardian'}):result;
  }
  async function requireSignedOut(): Promise<boolean> {
    const {data,error}=await client.auth.getSession();
    return !error && !data.session && !blocked && !storageFailed;
  }
  const read = <T>(action: () => Promise<Result<T>>): Promise<Result<T>> => transitioning ? Promise.resolve(failure<T>('invalid_state')) : safe(action);
  async function sendInvite(body: Record<string,string>): Promise<Result<GuardianInvitation>> {
    if (blocked || retainedRevoked || storageFailed) return failure('unauthorized');
    const snapshot=generation;
    const {data,error}=await client.functions.invoke('guardian-invite',{body});
    if(snapshot!==generation||storageFailed||blocked) return failure('invalid_state');
    return error?failure():decode(data,invite);
  }
  return {
    // TaskRpcArguments is an exact subset of the combined SDK RPC map; the
    // indexed access through an intersection is not inferred by TypeScript.
    ...createTaskRpcPort((name,args,valid) => read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createRoutineRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createGuidedRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createTaskGroupRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createTaskCompletionRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createRewardRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    ...createSchoolEventRpcPort((name,args,valid)=>read(()=>rpc(name,args as AccessRpcArguments[typeof name],valid))),
    listGuardianInvites: input=>id(input.familyId)?read(()=>rpc('list_guardian_invites',{p_family_id:input.familyId},coordination)):Promise.resolve(failure('validation_error')),
    issueGuardianInvite: input=>id(input.familyId)&&text(input.email)&&input.email.trim().length<=254?read(()=>sendInvite({action:'issue',familyId:input.familyId,email:input.email.trim()})):Promise.resolve(failure('validation_error')),
    resendGuardianInvite: input=>id(input.familyId)&&id(input.invitationId)?read(()=>sendInvite({action:'resend',familyId:input.familyId,invitationId:input.invitationId})):Promise.resolve(failure('validation_error')),
    revokeGuardianInvite: input=>read(()=>rpc('revoke_guardian_invitation',{p_family_id:input.familyId,p_invitation_id:input.invitationId},nothing)),
    revokeGuardianMembership: input=>read(()=>rpc('revoke_guardian_membership',{p_family_id:input.familyId,p_membership_id:input.membershipId},nothing)),
    acceptGuardianInvite: input=>change(async()=>{
      const token=text(input.token)?input.token.trim().toLowerCase():'';
      if(!/^[0-9a-f]{64}$/.test(token)||!text(input.displayName)||input.displayName.trim().length>100)
        return failure('validation_error');
      if(blocked||storageFailed) return failure('unauthorized');
      const oldRevoked=retainedRevoked;
      const {data,error}=await client.auth.getSession();
      if(error||data.session?.user.is_anonymous) return failure('unauthorized');
      // Credentials on an already-signed-in tab are a stale form, not permission to discard its identity.
      if(data.session&&input.credentials) return failure('invalid_state');
      let newLogin=false;
      if(!data.session) {
        if(!input.credentials) return failure('unauthorized');
        const signed=await client.auth.signInWithPassword({email:input.credentials.email.trim(),password:input.credentials.password});
        if(signed.error) return failure(signed.error.code==='invalid_credentials'?'invalid_credentials':signed.error.code==='email_not_confirmed'?'email_confirmation_required':signed.error.status===429?'rate_limited':(signed.error.status===0||signed.error.status!==undefined&&signed.error.status>=500)?'unavailable':'unauthorized');
        if(!signed.data.session||signed.data.session.user.is_anonymous||storageFailed) {
          await clearSession(); retainedRevoked=oldRevoked; identityChanged(); return failure('unauthorized');
        }
        newLogin=true; retainedRevoked=false;
      } else if(retainedRevoked) return failure('invalid_state');
      const accepted=await rpc('accept_guardian_invitation',{p_token:token,p_display_name:input.displayName.trim()},context);
      if(accepted.ok && accepted.data.kind==='guardian') { retainedRevoked=false; lastGuardianScope=guardianScope(accepted.data); identityChanged(); return accepted; }
      if(newLogin) { await clearSession(); retainedRevoked=oldRevoked; identityChanged(); }
      return accepted.ok?failure('invalid_state'):accepted;
    }),
    signUpGuardian: input => change(async () => {
      if (!(await requireSignedOut())) return failure('invalid_state');
      const {data,error}=await client.auth.signUp({email:input.email,password:input.password});
      if (error) return failure(error.status===429?'rate_limited':'validation_error');
      if (data.session) { await clearSession(); identityChanged(); return failure('invalid_state'); }
      return success({confirmationRequired:true as const});
    }),
    loginGuardian: input => change(async () => {
      if (!(await requireSignedOut())) return failure('invalid_state');
      const {error}=await client.auth.signInWithPassword({email:input.email,password:input.password});
      if (error) return failure(error.code==='email_not_confirmed'?'email_confirmation_required':error.status===429?'rate_limited':'unauthorized');
      retainedRevoked=false;
      identityChanged();
      return getContext();
    }),
    signOut: () => change(async () => {
      const result=await clearSession();
      if (result.ok) retainedRevoked=false;
      identityChanged();
      return result;
    }),
    getContext: async () => {
      // Context revalidation may coincide with explicit login/accept/logout.
      // Wait for the serialized transition rather than report a transient
      // invalid_state that would unmount a public form. The internal context
      // reader used by a transition is intentionally unchanged (no self-wait).
      const optionalLabelStartedAt=Date.now();
      for(let attempt=0;attempt<3;attempt++){
        if(transitioning) await transition;
        if(transitioning) continue;
        if(retainedRevoked) return success<AccessContext>({kind:'revoked'});
        const snapshot=generation;
        const result=await read(()=>getContext(optionalLabelStartedAt));
        if(!transitioning && retainedRevoked) return success<AccessContext>({kind:'revoked'});
        // Never return a response from a retired generation; only retry known
        // local races. A stable server denial (including invalid_state) stands.
        if(transitioning || snapshot!==generation) continue;
        return result;
      }
      return failure<AccessContext>('invalid_state');
    },
    createFamily: input => read(()=>rpc('create_family',{p_name:input.name,p_guardian_name:input.guardianName,p_timezone:input.timezone},context)),
    createChild: input => input.avatarKey != null && !isChildAvatarKey(input.avatarKey)
      ? Promise.resolve(failure('validation_error'))
      : read(()=>rpc('create_child',{p_family_id:input.familyId,p_display_name:input.displayName,
          ...(input.avatarKey === undefined ? {} : {p_avatar_key:input.avatarKey})},child)),
    generatePairingCode: input => read(()=>rpc('generate_pairing_code',{p_child_id:input.childId},pairing)),
    pairChildDevice: input => change(async () => {
      if (blocked || storageFailed) return failure('unauthorized');
      const {data,error}=await client.auth.getSession();
      if (error) return failure();
      if (data.session && !data.session.user.is_anonymous) return failure('unauthorized');
      if (data.session && retainedRevoked) return failure('invalid_state');
      if (!data.session) {
        const signed=await client.auth.signInAnonymously();
        if (signed.error) return failure(signed.error.status===429?'rate_limited':'unavailable');
        retainedRevoked=false;
        identityChanged();
      }
      const current=await getContext();
      if (!current.ok) return current;
      if (current.data.kind!=='unpaired-child') return failure('invalid_state');
      const paired=await rpc('pair_child_device',{p_code:input.code,p_device_label:input.deviceLabel??null},context);
      if (paired.ok) identityChanged();
      return paired;
    }),
    listChildDevices: input => read(()=>rpc('list_child_devices',{p_child_id:input.childId},devices)),
    revokeProfileAccess: input => read(()=>rpc('revoke_profile_access',{p_access_id:input.accessId},nothing)),
    revokePairingCode: input => read(()=>rpc('revoke_pairing_code',{p_code_id:input.codeId},nothing)),
    subscribeIdentityChange: listener => { listeners.add(listener); return () => {listeners.delete(listener);}; },
  };
}

