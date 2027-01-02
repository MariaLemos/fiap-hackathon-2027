'use client';
import { useMemo } from 'react';
import { AccessNotice,Button,Heading,RoutineColumns,RoutineFlex,RoutineFrame,useRoutineWide } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { routes,useAppNavigation } from '../navigation';
import { PointsWalletPanel } from '../completion/points-wallet-panel';
import type { RewardIntentScope } from './redeem-intent';
import { verifyRewardScope } from './use-reward-queries';
import { RewardChildScopeContent } from './reward-child-scope-content';

/** Platform supplies a secure operation ID factory; no weak fallback. */
import { createSecureOperationId } from './create-operation-id';
export function ChildRewardsScreen({createOperationId=createSecureOperationId}:{createOperationId?:()=>string}={}){
 const {state,epoch,rewards,rewardIntentMemory}=useFamilyAccess();
 const navigation=useAppNavigation(),wide=useRoutineWide();
 const context=state.status==='ready'&&state.context.kind==='child'?state.context:null;
 const familyId=context?.family.id,childId=context?.profile.id;
 const scope=useMemo<RewardIntentScope|undefined>(()=>familyId&&childId&&rewards?
  {port:rewards,epoch,profileId:childId,familyId,childId,role:'child'}:undefined,[rewards,epoch,familyId,childId]);
 if(!context||!familyId||!childId)return null;
 return <RoutineFrame logo={navigation.compactLogo??navigation.logo} action={<Button variant="link" icon="left" onPress={()=>navigation.replace(routes.child)}>Voltar</Button>}>
  <Heading>Recompensas</Heading>
  {!scope||!rewardIntentMemory?<AccessNotice kind="info">As recompensas ainda não estão disponíveis nesta versão.</AccessNotice>:
   <PointsWalletPanel familyId={familyId} childId={childId} verifyRewardAccess={()=>verifyRewardScope(scope)} renderAuthorized={(wallet,balance,onRewardDenial)=>
    <RoutineColumns wide={wide}>
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}>{wallet}</RoutineFlex>
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}>{balance===undefined?<AccessNotice kind="info">Confira seus pontos para acessar os resgates.</AccessNotice>:
        <RewardChildScopeContent key={epoch+':'+familyId+':'+childId} scope={scope} memory={rewardIntentMemory}
         balance={balance} onRewardDenial={onRewardDenial} childName={context.profile.displayName} createOperationId={createOperationId}/>}</RoutineFlex>
    </RoutineColumns>}/>}
 </RoutineFrame>;
}
