'use client';
import { useState } from 'react';
import { AccessNotice,Button,ChoiceGroup,Heading,RoutineFrame,RoutineText } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { routes,useAppNavigation } from '../navigation';
import { GuardianRewardFamily } from './guardian-reward-family';

import { createSecureOperationId } from './create-operation-id';
export function GuardianRewardsScreen({createOperationId=createSecureOperationId}:{createOperationId?:()=>string}={}){
 const {state,epoch,rewards,rewardIntentMemory,rewardCreateMemory}=useFamilyAccess(),navigation=useAppNavigation();
 const [familyId,setFamilyId]=useState<string>();
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const {profile,families}=state.context,family=families.length===1?families[0]:families.find(f=>f.id===familyId);
 const familyLabels=Object.fromEntries(families.map(f=>[f.id,f.name]));
 return <RoutineFrame logo={navigation.compactLogo??navigation.logo} action={<Button variant="link" icon="left" onPress={()=>navigation.replace(routes.family)}>Voltar</Button>}>
  <Heading>Recompensas</Heading>
  {!rewards||!rewardIntentMemory||!rewardCreateMemory?<AccessNotice kind="info">As recompensas ainda não estão disponíveis nesta versão.</AccessNotice>:<>
    {families.length>1&&<ChoiceGroup label="Família" values={families.map(f=>f.id)} selected={family?.id} labels={familyLabels}
      onChange={setFamilyId} pending={false} appearance="segment"/>}
    {family?<GuardianRewardFamily key={epoch+':'+profile.id+':'+family.id} epoch={epoch} profileId={profile.id} family={family}
      rewards={rewards} memory={rewardIntentMemory} createMemory={rewardCreateMemory} createOperationId={createOperationId}/>:<RoutineText>Escolha uma família.</RoutineText>}
  </>}
 </RoutineFrame>;
}

