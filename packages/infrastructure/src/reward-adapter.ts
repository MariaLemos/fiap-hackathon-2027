import {
  canonicalOccurrenceId, createRewardUseCases, validReward, validRewardCatalog,
  validRedemptionHistory, validRewardRedemption, validRedeemRewardResult,
  type RewardPort, type Reward, type RewardCatalog, type RedemptionHistory,
  type RewardRedemption, type RedeemRewardResult, type Result, type TaskIcon,
} from '@hackathon/core';

export type RewardRpcArguments = {
  list_rewards: {p_family_id:string;p_limit:number;p_before_created_at:string|null;p_before_id:string|null};
  save_reward: {p_family_id:string;p_reward_id:string;p_expected_version:string|null;p_title:string;
    p_description:string|null;p_icon_key:TaskIcon|null;p_cost:string};
  archive_reward: {p_family_id:string;p_reward_id:string;p_expected_version:string};
  list_reward_redemptions: {p_family_id:string;p_child_id:string;p_limit:number;p_before_redeemed_at:string|null;p_before_id:string|null};
  redeem_reward: {p_family_id:string;p_child_id:string;p_reward_id:string;p_operation_key:string;
    p_expected_version:string;p_expected_cost:string};
  fulfill_reward: {p_family_id:string;p_child_id:string;p_redemption_id:string};
};
type CallRewardRpc = <Name extends keyof RewardRpcArguments,T>(
  name:Name,args:RewardRpcArguments[Name],valid:(o:unknown)=>o is T
)=>Promise<Result<T>>;
const matchesId=(actual:string,expected:string)=>canonicalOccurrenceId(actual)===expected;
const nextVersion=(v:string)=>BigInt(v)+1n;

export function createRewardRpcPort(call:CallRewardRpc):RewardPort {
  // The same canonical input validator applies to direct adapter callers and use cases.
  return createRewardUseCases({
    listRewards:input=>{
      const limit=input.limit??50;
      return call('list_rewards',{p_family_id:input.familyId,p_limit:limit,
        p_before_created_at:input.before?.createdAt??null,p_before_id:input.before?.id??null},
        (o:unknown):o is RewardCatalog=>validRewardCatalog(o)&&matchesId(o.familyId,input.familyId)&&o.rewards.length<=limit);
    },
    saveReward:input=>call('save_reward',{p_family_id:input.familyId,p_reward_id:input.rewardId,
      p_expected_version:input.expectedVersion??null,p_title:input.title,p_description:input.description??null,
      p_icon_key:input.iconKey??null,p_cost:input.cost},
      (o:unknown):o is Reward=>validReward(o)&&matchesId(o.familyId,input.familyId)&&o.archivedAt===null&&
        matchesId(o.id,input.rewardId)&&
        BigInt(o.version)===(input.expectedVersion===undefined?1n:nextVersion(input.expectedVersion))&&
        o.title===input.title&&o.description===(input.description??null)&&o.iconKey===(input.iconKey??null)&&o.cost===input.cost),
    archiveReward:input=>call('archive_reward',{p_family_id:input.familyId,p_reward_id:input.rewardId,
      p_expected_version:input.expectedVersion},
      (o:unknown):o is Reward=>validReward(o)&&matchesId(o.familyId,input.familyId)&&matchesId(o.id,input.rewardId)&&
        o.archivedAt!==null&&BigInt(o.version)===nextVersion(input.expectedVersion)),
    listRewardRedemptions:input=>{
      const limit=input.limit??50;
      return call('list_reward_redemptions',{p_family_id:input.familyId,p_child_id:input.childId,p_limit:limit,
        p_before_redeemed_at:input.before?.redeemedAt??null,p_before_id:input.before?.id??null},
        (o:unknown):o is RedemptionHistory=>validRedemptionHistory(o)&&matchesId(o.familyId,input.familyId)&&
          matchesId(o.childId,input.childId)&&o.redemptions.length<=limit);
    },
    redeemReward:input=>call('redeem_reward',{p_family_id:input.familyId,p_child_id:input.childId,
      p_reward_id:input.rewardId,p_operation_key:input.operationKey,p_expected_version:input.expectedVersion,
      p_expected_cost:input.expectedCost},
      (o:unknown):o is RedeemRewardResult=>validRedeemRewardResult(o)&&matchesId(o.redemption.familyId,input.familyId)&&
        matchesId(o.redemption.childId,input.childId)&&matchesId(o.redemption.rewardId,input.rewardId)&&
        matchesId(o.redemption.operationKey,input.operationKey)&&o.redemption.cost===input.expectedCost&&
        o.redemption.offerVersion===input.expectedVersion),
    fulfillReward:input=>call('fulfill_reward',{p_family_id:input.familyId,p_child_id:input.childId,
      p_redemption_id:input.redemptionId},(o:unknown):o is RewardRedemption=>validRewardRedemption(o)&&
      matchesId(o.familyId,input.familyId)&&matchesId(o.childId,input.childId)&&matchesId(o.id,input.redemptionId)&&o.status==='fulfilled'),
  });
}
