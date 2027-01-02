import { canonicalOccurrenceId, validReward, type Reward, type RewardPort, type SaveRewardInput } from '@hackathon/core';
type CreateDraft=Pick<SaveRewardInput,'title'|'description'|'iconKey'|'cost'>;

export type RewardCreateScope = {port:RewardPort;epoch:number;profileId:string;familyId:string;role:'guardian'};
export type RewardCreateIntent = Readonly<{input:Readonly<SaveRewardInput>;phase:'ready'|'submitting'|'unknown'}>;
type Entry={scope:RewardCreateScope;intent:RewardCreateIntent};
const sameIdentity=(a:RewardCreateScope,b:RewardCreateScope)=>a.port===b.port&&a.epoch===b.epoch&&a.profileId===b.profileId;
const sameScope=(a:RewardCreateScope,b:RewardCreateScope)=>sameIdentity(a,b)&&a.familyId===b.familyId;
const canonical=(scope:RewardCreateScope):RewardCreateScope|undefined=>{
 const profileId=canonicalOccurrenceId(scope.profileId),familyId=canonicalOccurrenceId(scope.familyId);
 if(!profileId||!familyId||scope.role!=='guardian'||!Number.isSafeInteger(scope.epoch)||scope.epoch<0)return;
 return {...scope,profileId,familyId};
};
export function matchesRewardCreation(input:SaveRewardInput,result:unknown):result is Reward{
 return input.expectedVersion===undefined&&validReward(result)&&result.version==='1'&&result.archivedAt===null&&
  canonicalOccurrenceId(result.id)===canonicalOccurrenceId(input.rewardId)&&
  canonicalOccurrenceId(result.familyId)===canonicalOccurrenceId(input.familyId)&&
  result.title===input.title.trim()&&result.description===(input.description?.trim()||null)&&
  result.iconKey===(input.iconKey??null)&&result.cost===input.cost;
}

/** In-memory across route remounts; a transport failure never allocates another UUID. */
export function createRewardCreateMemory(){
 let owner:RewardCreateScope|undefined,minimumEpoch=0,suspended=false;
 const entries:Entry[]=[];
 const listeners=new Set<()=>void>();
 const emit=()=>{for(const fn of listeners)fn();};
 const active=(raw:RewardCreateScope)=>{
  const scope=canonical(raw);return !suspended&&scope&&owner&&sameIdentity(owner,scope)?scope:undefined;
 };
 const find=(scope:RewardCreateScope)=>entries.findIndex(entry=>sameScope(scope,entry.scope));
 const transition=(raw:RewardCreateScope,id:string,from:RewardCreateIntent['phase'],to:RewardCreateIntent['phase'])=>{
  const scope=active(raw);if(!scope)return false;
  const entry=entries[find(scope)];if(!entry||entry.intent.input.rewardId!==id||entry.intent.phase!==from)return false;
  entry.intent=Object.freeze({...entry.intent,phase:to});emit();return true;
 };
 return {
  activate(raw:RewardCreateScope){
   const scope=canonical(raw);if(!scope||suspended||scope.epoch<minimumEpoch||(owner&&scope.epoch<owner.epoch))return false;
   if(!owner||!sameIdentity(owner,scope)){owner=scope;entries.length=0;minimumEpoch=scope.epoch;emit();}
   return true;
  },
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  get(raw:RewardCreateScope):RewardCreateIntent|undefined{
   const scope=active(raw);return scope?entries[find(scope)]?.intent:undefined;
  },
  begin(raw:RewardCreateScope,value:CreateDraft,newId:()=>string):RewardCreateIntent|undefined{
   const scope=active(raw);if(!scope)return;
   const existing=entries[find(scope)];if(existing)return existing.intent;
   let id:string|undefined;try{id=canonicalOccurrenceId(newId());}catch{return;}
   if(!id)return;
   const input:SaveRewardInput=Object.freeze({familyId:scope.familyId,rewardId:id,title:value.title.trim(),
    description:value.description?.trim()||null,iconKey:value.iconKey??null,cost:value.cost});
   const intent:RewardCreateIntent=Object.freeze({input,phase:'ready'});
   entries.push({scope,intent});emit();return intent;
  },
  take(raw:RewardCreateScope,id:string):SaveRewardInput|undefined{
   const scope=active(raw);if(!scope)return;
   const entry=entries[find(scope)];if(!entry||entry.intent.input.rewardId!==id||entry.intent.phase==='submitting')return;
   const input=entry.intent.input;
   entry.intent=Object.freeze({...entry.intent,phase:'submitting'});emit();return {...input};
  },
  markUnknown(raw:RewardCreateScope,id:string){return transition(raw,id,'submitting','unknown');},
  settle(raw:RewardCreateScope,id:string){
   const scope=active(raw);if(!scope)return false;
   const index=find(scope);if(index<0||entries[index].intent.input.rewardId!==id)return false;
   entries.splice(index,1);emit();return true;
  },
  retireScope(raw:RewardCreateScope){
   const scope=active(raw);if(!scope)return;
   const index=find(scope);if(index>=0){entries.splice(index,1);emit();}
  },
  reconcile(raw:{port:RewardPort;epoch:number;profileId:string;familyIds:readonly string[]}){
   if(raw.epoch<minimumEpoch)return;
   if(!owner||(!suspended&&owner.epoch!==raw.epoch)||owner.port!==raw.port||owner.profileId!==canonicalOccurrenceId(raw.profileId)){
    const changed=Boolean(owner||entries.length||suspended);
    entries.length=0;owner=undefined;minimumEpoch=Math.max(minimumEpoch,raw.epoch);suspended=false;
    if(changed)emit();return;
   }
   const allowed=new Set(raw.familyIds.map(id=>canonicalOccurrenceId(id)));
   let changed=suspended;
   if(suspended){
    owner={...owner,epoch:raw.epoch};
    for(const entry of entries)entry.scope={...entry.scope,epoch:raw.epoch};
    suspended=false;minimumEpoch=raw.epoch;
   }
   for(let i=entries.length-1;i>=0;i--)if(!allowed.has(entries[i].scope.familyId)){entries.splice(i,1);changed=true;}
   if(changed)emit();
  },
  suspendIdentity(nextEpoch:number){
   minimumEpoch=Math.max(minimumEpoch,nextEpoch);suspended=true;
   for(let i=entries.length-1;i>=0;i--){
    if(entries[i].intent.phase==='ready')entries.splice(i,1);
    else if(entries[i].intent.phase==='submitting')
     entries[i].intent=Object.freeze({...entries[i].intent,phase:'unknown'});
   }
   emit();
  },
  retireIdentity(nextEpoch:number){
   minimumEpoch=Math.max(minimumEpoch,nextEpoch);suspended=false;
   if(owner||entries.length){owner=undefined;entries.length=0;emit();}
  }
 };
}
export type RewardCreateMemory=ReturnType<typeof createRewardCreateMemory>;
