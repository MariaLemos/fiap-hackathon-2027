export type AccessError = 'unauthorized' | 'forbidden' | 'validation_error' | 'conflict' | 'invalid_state'
  | 'invalid_code' | 'invalid_credentials' | 'rate_limited' | 'unavailable' | 'email_confirmation_required' | 'insufficient_points';
export type AccessResult<T> = { ok: true; data: T } | { ok: false; error: AccessError };
export type Result<T> = AccessResult<T>;

export const CHILD_AVATAR_KEYS = ['star', 'heart', 'book', 'sports', 'sleep', 'cat', 'butterfly', 'crown'] as const;
export type ChildAvatarKey = typeof CHILD_AVATAR_KEYS[number];
export function isChildAvatarKey(value: unknown): value is ChildAvatarKey {
  return typeof value === 'string' && CHILD_AVATAR_KEYS.some(key => key === value);
}

export type ChildSummary = Readonly<{ id: string; displayName: string; avatarKey: string | null }>;
export type FamilySummary = Readonly<{ id: string; name: string; timezone: string; children: ChildSummary[] }>;
export type GuardianSummary = Readonly<{ id: string; displayName: string }>;
export type DeviceSummary = Readonly<{ id: string; label: string | null; createdAt: string; revokedAt: string | null }>;
export type PairingCode = Readonly<{ id: string; code: string; expiresAt: string }>;
export type AccessContext =
  | { kind: 'signed-out' | 'unpaired-child' | 'revoked' }
  | { kind: 'unbound-guardian'; accountEmail?: string }
  | { kind: 'guardian'; profile: GuardianSummary; families: FamilySummary[] }
  | { kind: 'child'; profile: ChildSummary; family: { id: string; name: string } };

export type GuardianCredentials = { email: string; password: string };
export type CreateFamilyInput = { name: string; guardianName: string; timezone: string };
export type CreateChildInput = { familyId: string; displayName: string; avatarKey?: ChildAvatarKey | null };
export type PairChildDeviceInput = { code: string; deviceLabel?: string };

/** Session and authorization remain owned by the adapter/server; DTOs never contain tokens. */
export interface FamilyAccessPort {
  signUpGuardian(input: GuardianCredentials): Promise<Result<{ confirmationRequired: true }>>;
  loginGuardian(input: GuardianCredentials): Promise<Result<AccessContext>>;
  signOut(): Promise<Result<null>>;
  getContext(): Promise<Result<AccessContext>>;
  createFamily(input: CreateFamilyInput): Promise<Result<AccessContext>>;
  createChild(input: CreateChildInput): Promise<Result<ChildSummary>>;
  generatePairingCode(input: { childId: string }): Promise<Result<PairingCode>>;
  pairChildDevice(input: PairChildDeviceInput): Promise<Result<AccessContext>>;
  listChildDevices(input: { childId: string }): Promise<Result<DeviceSummary[]>>;
  revokeProfileAccess(input: { accessId: string }): Promise<Result<null>>;
  revokePairingCode(input: { codeId: string }): Promise<Result<null>>;
  /** Signals identity/session change without exposing credentials. */
  subscribeIdentityChange(listener: () => void): () => void;
}
