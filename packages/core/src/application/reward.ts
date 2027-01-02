import type { Result } from './family-access';
import { canonicalOccurrenceId, validOccurrenceId } from './guided-task';
import { taskIcons, validLocalDate, type TaskIcon } from './task-definition';

export type Reward = {
  id: string;
  familyId: string;
  title: string;
  description: string | null;
  iconKey: TaskIcon | null;
  cost: string;
  version: string;
  createdAt: string;
  archivedAt: string | null;
};

export type RewardRedemption = {
  id: string;
  rewardId: string;
  familyId: string;
  childId: string;
  operationKey: string;
  offerVersion: string;
  title: string;
  cost: string;
  actorId: string;
  actorName: string;
  redeemedAt: string;
} & (
  | { status: 'redeemed'; fulfilledAt: null; fulfilledById: null; fulfilledByName: null }
  | { status: 'fulfilled'; fulfilledAt: string; fulfilledById: string; fulfilledByName: string }
);

export type RewardCatalog = { familyId: string; rewards: Reward[] };
export type RedemptionHistory = { familyId: string; childId: string; redemptions: RewardRedemption[] };
export type RedeemRewardResult = { redemption: RewardRedemption; balance: string };
export type RewardCursor = { createdAt: string; id: string };
export type RedemptionCursor = { redeemedAt: string; id: string };
export type ListRewardsInput = { familyId: string; limit?: number; before?: RewardCursor };
export type SaveRewardInput = {
  familyId: string;
  /** Creation uses a fresh client-generated UUID; exact retries reuse it.
   * An expectedVersion is supplied only for edits. */
  rewardId: string;
  expectedVersion?: string;
  title: string;
  description?: string | null;
  iconKey?: TaskIcon | null;
  cost: string;
};
export type ArchiveRewardInput = { familyId: string; rewardId: string; expectedVersion: string };
export type ListRedemptionsInput = { familyId: string; childId: string; limit?: number; before?: RedemptionCursor };
export type RedeemRewardInput = {
  familyId: string; childId: string; rewardId: string; operationKey: string;
  expectedVersion: string; expectedCost: string;
};
export type FulfillRewardInput = { familyId: string; childId: string; redemptionId: string };

export interface RewardPort {
  listRewards(input: ListRewardsInput): Promise<Result<RewardCatalog>>;
  saveReward(input: SaveRewardInput): Promise<Result<Reward>>;
  archiveReward(input: ArchiveRewardInput): Promise<Result<Reward>>;
  listRewardRedemptions(input: ListRedemptionsInput): Promise<Result<RedemptionHistory>>;
  redeemReward(input: RedeemRewardInput): Promise<Result<RedeemRewardResult>>;
  fulfillReward(input: FulfillRewardInput): Promise<Result<RewardRedemption>>;
}

const object = (o: unknown): o is Record<string, unknown> =>
  typeof o === 'object' && o !== null && !Array.isArray(o);

const MAX_BIGINT = 9223372036854775807n;
export function validRewardDecimal(o: unknown, allowZero = false): o is string {
  return typeof o === 'string' && /^(0|[1-9][0-9]{0,18})$/.test(o) &&
    (allowZero || o !== '0') && BigInt(o) <= MAX_BIGINT;
}

function validTimestamp(o: unknown): o is string {
  if (typeof o !== 'string' || o.length > 32) return false;
  const stamp = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,6})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(o);
  return stamp !== null && validLocalDate(stamp[1]) && Number.isFinite(Date.parse(o));
}
const validText = (o: unknown, limit: number): o is string =>
  typeof o === 'string' && o.trim().length > 0 && [...o].length <= limit;
const validDescription = (o: unknown): o is string | null =>
  o === null || (typeof o === 'string' && [...o].length <= 1000);
const validIcon = (o: unknown): o is TaskIcon | null =>
  o === null || (typeof o === 'string' && taskIcons.some(icon => icon === o));
const validLimit = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 100;
const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function validReward(o: unknown): o is Reward {
  return object(o) && validOccurrenceId(o.id) && validOccurrenceId(o.familyId) &&
    validText(o.title, 120) && validDescription(o.description) && validIcon(o.iconKey) &&
    validRewardDecimal(o.cost) && validRewardDecimal(o.version) && validTimestamp(o.createdAt) &&
    (o.archivedAt === null || validTimestamp(o.archivedAt));
}
export function validRewardRedemption(o: unknown): o is RewardRedemption {
  if (!object(o) || !validOccurrenceId(o.id) || !validOccurrenceId(o.rewardId) ||
      !validOccurrenceId(o.familyId) || !validOccurrenceId(o.childId) || !validOccurrenceId(o.operationKey) ||
      !validRewardDecimal(o.offerVersion) || !validText(o.title, 120) ||
      !validRewardDecimal(o.cost) || !validOccurrenceId(o.actorId) ||
      !validText(o.actorName, 100) || !validTimestamp(o.redeemedAt)) return false;
  if (o.status === 'redeemed') {
    return o.fulfilledAt === null && o.fulfilledById === null && o.fulfilledByName === null;
  }
  return o.status === 'fulfilled' && validTimestamp(o.fulfilledAt) &&
    Date.parse(o.fulfilledAt) >= Date.parse(o.redeemedAt) &&
    validOccurrenceId(o.fulfilledById) && validText(o.fulfilledByName, 100);
}
export function validRewardCatalog(o: unknown): o is RewardCatalog {
  if (!object(o) || !validOccurrenceId(o.familyId) || !Array.isArray(o.rewards) ||
      o.rewards.length > 100 || !o.rewards.every(validReward)) return false;
  const familyId = o.familyId;
  const rewards = o.rewards as Reward[];
  return rewards.every(r => r.archivedAt === null && sameId(r.familyId, familyId)) &&
    new Set(rewards.map(r => r.id.toLowerCase())).size === rewards.length;
}
export function validRedemptionHistory(o: unknown): o is RedemptionHistory {
  if (!object(o) || !validOccurrenceId(o.familyId) || !validOccurrenceId(o.childId) ||
      !Array.isArray(o.redemptions) || o.redemptions.length > 100 || !o.redemptions.every(validRewardRedemption)) return false;
  const childId = o.childId, familyId = o.familyId;
  const redemptions = o.redemptions as RewardRedemption[];
  return redemptions.every(r => sameId(r.childId, childId) && sameId(r.familyId, familyId)) &&
    new Set(redemptions.map(r => r.id.toLowerCase())).size === redemptions.length &&
    new Set(redemptions.map(r => r.operationKey.toLowerCase())).size === redemptions.length;
}
export function validRedeemRewardResult(o: unknown): o is RedeemRewardResult {
  return object(o) && validRewardRedemption(o.redemption) && validRewardDecimal(o.balance, true);
}

export function createRewardUseCases(port: RewardPort): RewardPort {
  const invalid = <T>(): Promise<Result<T>> => Promise.resolve({ok: false, error: 'validation_error'});
  return {
    listRewards: input => {
      const familyId = canonicalOccurrenceId(input.familyId);
      const c = input.before;
      if (!familyId || (input.limit !== undefined && !validLimit(input.limit)) ||
          (c !== undefined && (!object(c) || !validTimestamp(c.createdAt) || !validOccurrenceId(c.id)))) return invalid();
      return port.listRewards({familyId, ...(input.limit === undefined ? {} : {limit:input.limit}),
        ...(c === undefined ? {} : {before:{createdAt:c.createdAt,id:c.id.toLowerCase()}})});
    },
    saveReward: input => {
      const familyId = canonicalOccurrenceId(input.familyId);
      const rewardId = canonicalOccurrenceId(input.rewardId);
      if (!familyId || !rewardId ||
          (input.expectedVersion !== undefined && !validRewardDecimal(input.expectedVersion)) ||
          !validText(input.title,120) || !validRewardDecimal(input.cost) ||
          (input.description !== undefined && !validDescription(input.description)) ||
          (input.iconKey !== undefined && !validIcon(input.iconKey))) return invalid();
      return port.saveReward({familyId, rewardId, ...(input.expectedVersion===undefined?{}:{expectedVersion:input.expectedVersion}),
        title:input.title.trim(), description:input.description?.trim() || null,
        iconKey:input.iconKey ?? null, cost:input.cost});
    },
    archiveReward: input => {
      const familyId = canonicalOccurrenceId(input.familyId), rewardId = canonicalOccurrenceId(input.rewardId);
      return familyId && rewardId && validRewardDecimal(input.expectedVersion) ?
        port.archiveReward({familyId,rewardId,expectedVersion:input.expectedVersion}) : invalid();
    },
    listRewardRedemptions: input => {
      const familyId = canonicalOccurrenceId(input.familyId), childId = canonicalOccurrenceId(input.childId), c=input.before;
      if (!familyId || !childId || (input.limit !== undefined && !validLimit(input.limit)) ||
          (c !== undefined && (!object(c) || !validTimestamp(c.redeemedAt) || !validOccurrenceId(c.id)))) return invalid();
      return port.listRewardRedemptions({familyId,childId, ...(input.limit === undefined ? {} : {limit:input.limit}),
        ...(c === undefined ? {} : {before:{redeemedAt:c.redeemedAt,id:c.id.toLowerCase()}})});
    },
    redeemReward: input => {
      const familyId=canonicalOccurrenceId(input.familyId),childId=canonicalOccurrenceId(input.childId),
        rewardId=canonicalOccurrenceId(input.rewardId),operationKey=canonicalOccurrenceId(input.operationKey);
      return familyId && childId && rewardId && operationKey &&
        validRewardDecimal(input.expectedVersion) && validRewardDecimal(input.expectedCost) ?
        port.redeemReward({familyId,childId,rewardId,operationKey,expectedVersion:input.expectedVersion,expectedCost:input.expectedCost}) : invalid();
    },
    fulfillReward: input => {
      const familyId=canonicalOccurrenceId(input.familyId),childId=canonicalOccurrenceId(input.childId),
        redemptionId=canonicalOccurrenceId(input.redemptionId);
      return familyId && childId && redemptionId ? port.fulfillReward({familyId,childId,redemptionId}) : invalid();
    }
  };
}
