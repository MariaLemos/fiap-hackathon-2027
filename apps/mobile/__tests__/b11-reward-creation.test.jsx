import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent,waitFor,act} from '@testing-library/react-native';
import {UIProvider} from '@hackathon/ui';
import {AccessRouteBoundary,FamilyAccessProvider,NavigationProvider,GuardianRewardsScreen} from '@hackathon/presentation';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const familyId=id(1),profileId=id(2),offerId=id(3);
const unavailable=async()=>({ok:false,error:'unavailable'});
const nav={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
async function press(label){const button=await screen.findByRole('button',{name:label});await waitFor(()=>expect(button).toBeEnabled());await fireEvent.press(button);}

test.each(['desmontagem do catálogo','retorno do background após nova autorização'])('criação incerta continua no mesmo UUID após %s',async(scenario)=>{
 let serverOffer,visible=[],release,heldVerification,releaseVerification;
 const verified={ok:true,data:{kind:'guardian',profile:{id:profileId,displayName:'Responsável'},
  families:[{id:familyId,name:'Exemplo',timezone:'America/Sao_Paulo',children:[]}]}};
 const getContext=jest.fn(async()=>heldVerification?await heldVerification:verified);
 const createId=jest.fn(()=>offerId);
 const saveReward=jest.fn(input=>{
  if(!serverOffer){
   serverOffer={id:input.rewardId,familyId:input.familyId,title:input.title,description:input.description??null,iconKey:input.iconKey??null,
    cost:input.cost,version:'1',createdAt:'2027-01-01T03:00:00.123456Z',archivedAt:null};
   return new Promise(resolve=>{release=resolve;});
  }
  expect(input.rewardId).toBe(serverOffer.id);
  expect(input.title).toBe(serverOffer.title);
  visible=[serverOffer];return Promise.resolve({ok:true,data:serverOffer});
 });
 const port={subscribeIdentityChange:()=>()=>{},getContext,
  signUpGuardian:unavailable,loginGuardian:unavailable,signOut:unavailable,createFamily:unavailable,createChild:unavailable,
  generatePairingCode:unavailable,pairChildDevice:unavailable,listChildDevices:unavailable,revokeProfileAccess:unavailable,revokePairingCode:unavailable,
  listRewards:async()=>({ok:true,data:{familyId,rewards:visible}}),saveReward,archiveReward:unavailable,listRewardRedemptions:unavailable,
  redeemReward:unavailable,fulfillReward:unavailable};
 const tree=active=><UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture" active={active}>
  <AccessRouteBoundary route="guardian"><GuardianRewardsScreen createOperationId={createId}/></AccessRouteBoundary>
 </FamilyAccessProvider></NavigationProvider></UIProvider>;
 const view=await render(tree(true));
 await press('Nova recompensa');
 await fireEvent.changeText(screen.getByTestId('reward-title'),'Passeio');
 await fireEvent.changeText(screen.getByTestId('reward-cost'),'5');
 await press('Salvar');
 await waitFor(()=>expect(saveReward).toHaveBeenCalledTimes(1));
 if(scenario==='desmontagem do catálogo'){
  await press('Resgates');
  expect(screen.queryByTestId('reward-create-pending')).toBeNull();
  await act(async()=>{release({ok:false,error:'unavailable'});});
  await press('Catálogo');
 }else{
  await view.rerender(tree(false));
  expect(screen.queryByTestId('reward-create-pending')).toBeNull();
  expect(screen.queryByRole('button',{name:'Nova recompensa'})).toBeNull();
  // A lost response arrives while suspended. It must not settle the new epoch.
  await act(async()=>{release({ok:false,error:'unavailable'});});
  const previousVerifications=getContext.mock.calls.length;
  heldVerification=new Promise(resolve=>{releaseVerification=resolve;});
  await view.rerender(tree(true));
  await waitFor(()=>expect(getContext.mock.calls.length).toBeGreaterThan(previousVerifications));
  // Server has not yet returned the verified same guardian/family.
  expect(screen.queryByTestId('reward-create-pending')).toBeNull();
  expect(screen.queryByRole('button',{name:'Nova recompensa'})).toBeNull();
  expect(saveReward).toHaveBeenCalledTimes(1);
  await act(async()=>{heldVerification=undefined;releaseVerification(verified);});
 }
 expect(saveReward).toHaveBeenCalledTimes(1);
 expect(createId).toHaveBeenCalledTimes(1);
 expect(await screen.findByTestId('reward-create-pending')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Nova recompensa'})).toBeDisabled();
 await press('Confirmar salvamento novamente');
 await waitFor(()=>expect(saveReward).toHaveBeenCalledTimes(2));
 expect(saveReward.mock.calls[0][0]).toEqual(saveReward.mock.calls[1][0]);
 expect(createId).toHaveBeenCalledTimes(1);
 await waitFor(()=>expect(screen.queryByTestId('reward-create-pending')).toBeNull());
 expect(await screen.findByText('Passeio')).toBeTruthy();
 await waitFor(()=>expect(screen.getByRole('button',{name:'Nova recompensa'})).toBeEnabled());
});
