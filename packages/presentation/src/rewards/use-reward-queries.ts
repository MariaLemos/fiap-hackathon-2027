'use client';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { RedemptionCursor,RewardCursor,RewardPort } from '@hackathon/core';
import { hardPointsDenial } from '../completion/points-access-denial';

const PAGE_SIZE=20;
type CatalogScope={port:RewardPort;epoch:number;profileId:string;familyId:string;role:'child'|'guardian'};
export type RedemptionScope=CatalogScope&{childId:string};
export const rewardCatalogKey=(scope:CatalogScope)=>['rewards',scope.epoch,scope.profileId,scope.familyId,scope.role] as const;
export const rewardRedemptionsKey=(scope:RedemptionScope)=>['reward-redemptions',scope.epoch,scope.profileId,scope.familyId,scope.childId] as const;
const retry=(n:number,error:Error)=>!hardPointsDenial(error)&&n<1;

/** Caller establishes current, authorized scope before mounting. Retired data uses distinct keys. */
export function useRewardCatalog(scope:CatalogScope,enabled:boolean){
 return useInfiniteQuery({
  queryKey:rewardCatalogKey(scope),enabled,gcTime:0,retry,
  initialPageParam:undefined as RewardCursor|undefined,
  queryFn:async({pageParam})=>{
   if(!enabled)throw Error('forbidden');
   const result=await scope.port.listRewards({familyId:scope.familyId,limit:PAGE_SIZE,...(pageParam?{before:pageParam}:{})});
   if(!result.ok)throw Error(result.error);
   if(result.data.familyId!==scope.familyId||result.data.rewards.some(r=>r.familyId!==scope.familyId||r.archivedAt!==null))throw Error('unavailable');
   return result.data;
  },
  getNextPageParam:last=>{
   if(last.rewards.length<PAGE_SIZE)return undefined;
   const r=last.rewards[last.rewards.length-1];return {createdAt:r.createdAt,id:r.id};
  },
 });
}
export function useRewardRedemptions(scope:RedemptionScope,enabled:boolean){
 return useInfiniteQuery({
  queryKey:rewardRedemptionsKey(scope),enabled,gcTime:0,retry,
  initialPageParam:undefined as RedemptionCursor|undefined,
  queryFn:async({pageParam})=>{
   if(!enabled)throw Error('forbidden');
   const result=await scope.port.listRewardRedemptions({familyId:scope.familyId,childId:scope.childId,limit:PAGE_SIZE,...(pageParam?{before:pageParam}:{})});
   if(!result.ok)throw Error(result.error);
   if(result.data.familyId!==scope.familyId||result.data.childId!==scope.childId||
      result.data.redemptions.some(r=>r.familyId!==scope.familyId||r.childId!==scope.childId))throw Error('unavailable');
   return result.data;
  },
  getNextPageParam:last=>{
   if(last.redemptions.length<PAGE_SIZE)return undefined;
   const r=last.redemptions[last.redemptions.length-1];return {redeemedAt:r.redeemedAt,id:r.id};
  },
 });
}
