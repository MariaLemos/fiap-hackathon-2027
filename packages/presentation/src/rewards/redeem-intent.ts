import { canonicalOccurrenceId, validReward, validRedeemRewardResult, type RedeemRewardInput, type Reward, type RewardPort } from '@hackathon/core';

/** In-memory only. Never retain auth tokens, persist intents across identities, or auto-send. */
export type RewardIntentScope = {
  port: RewardPort;
  epoch: number;
  profileId: string;
  familyId: string;
  childId: string;
  role: 'child' | 'guardian';
};
export type PendingRewardIntent = Readonly<{
  input: Readonly<RedeemRewardInput>;
  title: string;
  phase: 'ready' | 'submitting' | 'unknown';
}>;

type ScopedIntent = {owner: RewardIntentScope; intent: PendingRewardIntent};
type BeginResult = {ok:true;intent:PendingRewardIntent} | {ok:false;reason:'scope'|'unresolved'|'id_unavailable'};

const canonicalScope = (scope: RewardIntentScope): RewardIntentScope | undefined => {
  const profileId=canonicalOccurrenceId(scope.profileId), familyId=canonicalOccurrenceId(scope.familyId), childId=canonicalOccurrenceId(scope.childId);
  if (!profileId || !familyId || !childId || !Number.isSafeInteger(scope.epoch) || scope.epoch<0 ||
      (scope.role!=='child'&&scope.role!=='guardian') || (scope.role==='child'&&profileId!==childId)) return;
  return {...scope,profileId,familyId,childId};
};
/** Never settle an operation unless its response proves the exact actor and intent. */
export function matchesRedeemOutcome(raw:RewardIntentScope,input:RedeemRewardInput,result:unknown):boolean{
  const scope=canonicalScope(raw);
  if(!scope||!validRedeemRewardResult(result))return false;
  const r=result.redemption;
  return canonicalOccurrenceId(input.familyId)===scope.familyId&&canonicalOccurrenceId(input.childId)===scope.childId&&
    canonicalOccurrenceId(r.familyId)===scope.familyId&&canonicalOccurrenceId(r.childId)===scope.childId&&canonicalOccurrenceId(r.actorId)===scope.profileId&&
    canonicalOccurrenceId(r.rewardId)===canonicalOccurrenceId(input.rewardId)&&canonicalOccurrenceId(r.operationKey)===canonicalOccurrenceId(input.operationKey)&&
    r.offerVersion===input.expectedVersion&&r.cost===input.expectedCost;
}
const sameOwner=(a:RewardIntentScope,b:RewardIntentScope)=>a.port===b.port&&a.epoch===b.epoch&&
  a.profileId===b.profileId&&a.role===b.role;
const sameScope=(a:RewardIntentScope,b:RewardIntentScope)=>sameOwner(a,b)&&a.familyId===b.familyId&&a.childId===b.childId;
const sameOffer=(intent:PendingRewardIntent,offer:Reward)=>intent.input.rewardId===canonicalOccurrenceId(offer.id)&&
  intent.input.expectedVersion===offer.version&&intent.input.expectedCost===offer.cost;

/**
 * Held by the access provider across view remounts, not by the reward card.
 * An uncertain result keeps the original operation key. A different offer
 * cannot displace an unresolved operation in the same authorized child scope.
 * Caller must verify live access before every use and retire on hard denial.
 */
export function createRewardIntentMemory(){
  let owner:RewardIntentScope|undefined,minimumEpoch=0,suspended=false;
  const entries:ScopedIntent[]=[];
  const listeners=new Set<()=>void>();
  const emit=()=>{for(const listener of listeners)listener();};
  // Only the live provider activates/retire identities. An asynchronous
  // callback carrying an old epoch cannot overwrite the new owner's memory.
  const current=(raw:RewardIntentScope)=>{
    const scope=canonicalScope(raw);
    return !suspended&&scope&&owner&&sameOwner(owner,scope)?scope:undefined;
  };
  const find=(scope:RewardIntentScope)=>entries.findIndex(entry=>sameScope(entry.owner,scope));
  return {
    activate(raw:RewardIntentScope):boolean{
      const scope=canonicalScope(raw);
      if(!scope||suspended||scope.epoch<minimumEpoch||(owner&&scope.epoch<owner.epoch))return false;
      if(!owner||!sameOwner(owner,scope)){entries.length=0;owner=scope;minimumEpoch=scope.epoch;emit();}
      return true;
    },
    subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
    get(raw:RewardIntentScope):PendingRewardIntent|undefined{
      const scope=current(raw);if(!scope)return;
      return entries[find(scope)]?.intent;
    },
    // Invoke only from an explicit confirmation, never from render or polling.
    begin(raw:RewardIntentScope,offer:Reward,createOperationId:()=>string):BeginResult{
      const scope=current(raw);
      if(!scope||!validReward(offer)||offer.archivedAt!==null||canonicalOccurrenceId(offer.familyId)!==scope.familyId) return {ok:false,reason:'scope'};
      const index=find(scope);
      if(index>=0){
        const existing=entries[index].intent;
        return sameOffer(existing,offer)?{ok:true,intent:existing}:{ok:false,reason:'unresolved'};
      }
      let operationKey:string|undefined;
      try{operationKey=canonicalOccurrenceId(createOperationId());}catch{return {ok:false,reason:'id_unavailable'};}
      if(!operationKey)return {ok:false,reason:'id_unavailable'};
      const rewardId=canonicalOccurrenceId(offer.id);
      if(!rewardId)return {ok:false,reason:'scope'};
      const intent:PendingRewardIntent=Object.freeze({input:Object.freeze({familyId:scope.familyId,childId:scope.childId,rewardId,
        operationKey,expectedVersion:offer.version,expectedCost:offer.cost}),title:offer.title,phase:'ready'});
      entries.push({owner:scope,intent});emit();
      return {ok:true,intent};
    },
    // Atomically reserve the pending key for an explicit send/reconciliation.
    // This prevents double clicks but allows a deliberate same-key replay
    // after a transport outcome becomes unknown.
    take(raw:RewardIntentScope,operationKey:string):RedeemRewardInput|undefined{
      const scope=current(raw);if(!scope)return;
      const index=find(scope),entry=entries[index];
      if(!entry||entry.intent.input.operationKey!==operationKey||entry.intent.phase==='submitting')return;
      entry.intent=Object.freeze({...entry.intent,phase:'submitting'});emit();
      return {...entry.intent.input};
    },
    markUnknown(raw:RewardIntentScope,operationKey:string):boolean{
      const scope=current(raw);if(!scope)return false;
      const entry=entries[find(scope)];
      if(!entry||entry.intent.input.operationKey!==operationKey||entry.intent.phase!=='submitting')return false;
      entry.intent=Object.freeze({...entry.intent,phase:'unknown'});emit();return true;
    },
    // Use only after authoritative matching success or a known non-committing
    // result. A network error/invalid response must markUnknown instead.
    settle(raw:RewardIntentScope,operationKey:string):boolean{
      const scope=current(raw);if(!scope)return false;
      const index=find(scope);
      if(index<0||entries[index].intent.input.operationKey!==operationKey)return false;
      entries.splice(index,1);emit();return true;
    },
    retireScope(raw:RewardIntentScope){
      const scope=current(raw);if(!scope)return;
      const index=find(scope);if(index>=0){entries.splice(index,1);emit();}
    },
    suspendIdentity(nextEpoch:number){
      minimumEpoch=Math.max(minimumEpoch,nextEpoch);suspended=true;
      // An unsent ready intent can be discarded; an in-flight result can no
      // longer be observed reliably and must be queried with the same key.
      for(let i=entries.length-1;i>=0;i--){
        if(entries[i].intent.phase==='ready')entries.splice(i,1);
        else if(entries[i].intent.phase==='submitting')
          entries[i].intent=Object.freeze({...entries[i].intent,phase:'unknown'});
      }
      emit();
    },
    reconcile(raw:{port:RewardPort;epoch:number;profileId:string;role:'child'|'guardian';scopes:readonly {familyId:string;childIds:readonly string[]}[]}){
      if(raw.epoch<minimumEpoch)return;
      const profileId=canonicalOccurrenceId(raw.profileId);
      if(!owner||owner.port!==raw.port||owner.profileId!==profileId||owner.role!==raw.role||
         (!suspended&&owner.epoch!==raw.epoch)){
        const changed=Boolean(owner||entries.length||suspended);
        entries.length=0;owner=undefined;minimumEpoch=Math.max(minimumEpoch,raw.epoch);suspended=false;
        if(changed)emit();return;
      }
      const allowed=new Map(raw.scopes.map(s=>[canonicalOccurrenceId(s.familyId),new Set(s.childIds.map(id=>canonicalOccurrenceId(id)))]));
      let changed=suspended;
      if(suspended){
        owner={...owner,epoch:raw.epoch};
        for(const entry of entries)entry.owner={...entry.owner,epoch:raw.epoch};
        suspended=false;minimumEpoch=raw.epoch;
      }
      for(let i=entries.length-1;i>=0;i--)if(!allowed.get(entries[i].owner.familyId)?.has(entries[i].owner.childId)){
        entries.splice(i,1);changed=true;
      }
      if(changed)emit();
    },
    retireIdentity(nextEpoch=owner?owner.epoch+1:minimumEpoch){
      minimumEpoch=Math.max(minimumEpoch,nextEpoch);suspended=false;
      if(entries.length||owner){entries.length=0;owner=undefined;emit();}
    }
  };
}
export type RewardIntentMemory=ReturnType<typeof createRewardIntentMemory>;
