'use client';
import { createContext,useContext } from 'react';
import type { TaskGroupPort,TaskCompletionPort,RewardPort,GuidedTaskPort,RoutineReadPort,TaskDefinitionPort,AccessContext,AccessError,FamilyAccessPort,GuardianInvitePort } from '@hackathon/core';
import type { TimerStore } from '../execution-timer';
import type { GroupEditorMemory } from '../task-groups/editor-form';
import type { TaskEditorMemory } from '../tasks/task-editor-form';
import type { WeeklySelectionMemory } from '../routine/weekly-selection-memory';
import type { RewardIntentMemory } from '../rewards/redeem-intent';
import type { RewardCreateMemory } from '../rewards/reward-create-intent';
export type AccessScopeState =
  | { status: 'checking' }
  | { status: 'error'; error: AccessError }
  | { status: 'ready'; context: AccessContext };
type AccessScope = {
  /** Start time of the last successful authorization query, not its delivery. */
  verifiedAt: number;
  verifiedReceivedAt: number;
  verifiedAttempt: number;
  verifying: boolean;
  latestVerificationAttempt: () => number;
  state: AccessScopeState; port: FamilyAccessPort | null; guardianInvites?: GuardianInvitePort; taskDefinitions?: TaskDefinitionPort; routineRead?:RoutineReadPort; guidedTask?:GuidedTaskPort; taskGroups?:TaskGroupPort; taskCompletion?:TaskCompletionPort; rewards?:RewardPort; timerStore?:TimerStore; epoch: number; deviceLabel: string; active: boolean;
  refresh: () => Promise<void>; refreshForeground: () => Promise<void>; signOut: () => Promise<void>;
  taskEditorMemory: { current: TaskEditorMemory | undefined };
  weeklySelectionMemory: { current: WeeklySelectionMemory | undefined };
  groupEditorMemory: { current: GroupEditorMemory | undefined };
  rewardIntentMemory?: RewardIntentMemory;
  rewardCreateMemory?: RewardCreateMemory;
  deniedChildRoute: boolean; setDeniedChildRoute: (denied: boolean) => void;
};
export const ScopeContext = createContext<AccessScope | null>(null);

export function useFamilyAccess() {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error('FamilyAccessProvider ausente');
  return scope;
}
