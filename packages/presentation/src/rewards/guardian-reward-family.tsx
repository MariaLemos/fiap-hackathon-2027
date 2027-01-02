'use client';
import { useMemo,useState } from 'react';
import type { FamilySummary,RewardPort } from '@hackathon/core';
import { AccessNotice,ChoiceGroup,RoutineColumns,RoutineFlex,RoutineStack,RoutineText,useRoutineWide } from '@hackathon/ui';
import { PointsWalletPanel } from '../completion/points-wallet-panel';
import { GuardianRewardCatalog } from './guardian-reward-catalog';
import { verifyRewardScope } from './use-reward-queries';
import { RewardChildScopeContent } from './reward-child-scope-content';
import type { RewardIntentMemory,RewardIntentScope } from './redeem-intent';
import type { RewardCreateMemory } from './reward-create-intent';
type View='catalog'|'redemptions';
const viewLabels:Record<View,string>={catalog:'Catálogo',redemptions:'Resgates'};

export function GuardianRewardFamily({epoch,profileId,family,rewards,memory,createMemory,createOperationId}:{
 epoch:number;profileId:string;family:FamilySummary;rewards:RewardPort;memory:RewardIntentMemory;createMemory:RewardCreateMemory;createOperationId:()=>string;
}){
 const [view,setView]=useState<View>('catalog'),[childId,setChildId]=useState<string>(),wide=useRoutineWide();
 const child=family.children.length===1?family.children[0]:family.children.find(c=>c.id===childId);
 const catalogScope=useMemo(()=>({port:rewards,epoch,profileId,familyId:family.id,role:'guardian' as const}),[rewards,epoch,profileId,family.id]);
 const selectedId=child?.id;
 const scope=useMemo<RewardIntentScope|undefined>(()=>selectedId?{...catalogScope,childId:selectedId}:undefined,[catalogScope,selectedId]);
 const childLabels=Object.fromEntries(family.children.map(c=>[c.id,c.displayName]));
 return <RoutineStack gap={16}>
  <ChoiceGroup label="Recompensas" values={['catalog','redemptions'] as const} labels={viewLabels} selected={view} onChange={setView} pending={false} appearance="segment"/>
  {view==='catalog'?<GuardianRewardCatalog scope={catalogScope} createMemory={createMemory} createOperationId={createOperationId}/>:<>
    {family.children.length>1&&<ChoiceGroup label="Escolha o perfil" values={family.children.map(c=>c.id)} labels={childLabels} selected={child?.id}
     onChange={setChildId} pending={false} appearance="segment"/>}
    {family.children.length===0?<AccessNotice kind="info">Adicione um perfil para acompanhar os resgates.</AccessNotice>:
     !child||!scope?<RoutineText>Escolha um perfil para resgatar ou registrar uma entrega.</RoutineText>:
     <PointsWalletPanel key={child.id} familyId={family.id} childId={child.id} timezone={family.timezone}
      verifyRewardAccess={()=>verifyRewardScope(scope)} renderAuthorized={(wallet,balance,onRewardDenial)=><RoutineColumns wide={wide}>
       <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}>{wallet}</RoutineFlex>
       <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}>{balance===undefined?<AccessNotice kind="info">Confirme o saldo antes de realizar um resgate.</AccessNotice>:
        <RewardChildScopeContent key={epoch+':'+family.id+':'+child.id} scope={scope} memory={memory} balance={balance} onRewardDenial={onRewardDenial}
         childName={child.displayName} createOperationId={createOperationId} timezone={family.timezone}/>}</RoutineFlex>
      </RoutineColumns>}/>}
  </>}
 </RoutineStack>;
}
