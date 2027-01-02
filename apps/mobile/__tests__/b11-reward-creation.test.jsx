import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent,waitFor,act,within} from '@testing-library/react-native';
import {UIProvider} from '@hackathon/ui';
import {AccessRouteBoundary,FamilyAccessProvider,NavigationProvider,GuardianRewardsScreen,ChildRewardsScreen} from '@hackathon/presentation';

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

test.each(['resposta perdida em background','sucesso tardio após nova autorização'])('resgate infantil preserva operação após %s',async(scenario)=>{
 const childId=id(4),operationKey=id(5),redemptionId=id(6),entryId=id(7);
 const now='2027-01-01T03:00:00.123456Z';
 const offer={id:offerId,familyId,title:'Cinema',description:null,iconKey:'star',cost:'5',version:'1',createdAt:now,archivedAt:null};
 const expected={familyId,childId,rewardId:offerId,operationKey,expectedVersion:'1',expectedCost:'5'};
 const verified={ok:true,data:{kind:'child',profile:{id:childId,displayName:'Criança',avatarKey:'star'},family:{id:familyId,name:'Exemplo'}}};
 let redemption,release,heldVerification,releaseVerification,balance='12',entries=[];
 const createId=jest.fn(()=>operationKey);
 const getContext=jest.fn(async()=>heldVerification?await heldVerification:verified);
 const getPointsWallet=jest.fn(async input=>{
  expect(input).toEqual({childId});
  return {ok:true,data:{childId,balance}};
 });
 const getPointsHistory=jest.fn(async input=>{
  expect(input.childId).toBe(childId);
  return {ok:true,data:{childId,entries}};
 });
 const listRewardRedemptions=jest.fn(async input=>{
  expect(input).toMatchObject({familyId,childId});
  return {ok:true,data:{familyId,childId,redemptions:redemption?[redemption]:[]}};
 });
 const redeemReward=jest.fn(input=>{
  expect(input).toEqual(expected);
  if(!redemption){
   // The authoritative transaction commits once, but the original transport
   // response is withheld until the old component/epoch has been retired.
   redemption={id:redemptionId,rewardId:offerId,familyId,childId,operationKey,offerVersion:'1',title:offer.title,cost:'5',
    actorId:childId,actorName:'Criança',redeemedAt:now,status:'redeemed',fulfilledAt:null,fulfilledById:null,fulfilledByName:null};
   entries=[{kind:'debit',id:entryId,redemptionId,amount:'-5',actorId:childId,title:offer.title,createdAt:now}];
   balance='7';
   return new Promise(resolve=>{release=resolve;});
  }
  return Promise.resolve({ok:true,data:{redemption,balance}});
 });
 const port={subscribeIdentityChange:()=>()=>{},getContext,signOut:unavailable,
  submitMyTask:unavailable,approveTask:unavailable,completeForChild:unavailable,getPointsWallet,getPointsHistory,
  listRewards:jest.fn(async input=>{
   expect(input.familyId).toBe(familyId);
   return {ok:true,data:{familyId,rewards:[offer]}};
  }),
  listRewardRedemptions,redeemReward,saveReward:unavailable,archiveReward:unavailable,fulfillReward:unavailable};
 const tree=active=><UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture" active={active}>
  <AccessRouteBoundary route="child"><ChildRewardsScreen createOperationId={createId}/></AccessRouteBoundary>
 </FamilyAccessProvider></NavigationProvider></UIProvider>;
 const view=await render(tree(true));
 expect(await screen.findByTestId('points-wallet-balance')).toHaveTextContent('12 pontos');
 await press('Resgatar Cinema');
 await press('Resgatar');
 await waitFor(()=>expect(redeemReward).toHaveBeenCalledTimes(1));
 expect(createId).toHaveBeenCalledTimes(1);
 await view.rerender(tree(false));
 expect(screen.queryByTestId('reward-redeem-confirmation')).toBeNull();
 expect(screen.queryByTestId('points-wallet-balance')).toBeNull();
 expect(screen.queryByTestId('redeem-reward-'+offerId)).toBeNull();
 if(scenario==='resposta perdida em background')await act(async()=>{release({ok:false,error:'unavailable'});});
 const previousVerifications=getContext.mock.calls.length;
 heldVerification=new Promise(resolve=>{releaseVerification=resolve;});
 await view.rerender(tree(true));
 await waitFor(()=>expect(getContext.mock.calls.length).toBeGreaterThan(previousVerifications));
 expect(screen.queryByTestId('reward-redeem-confirmation')).toBeNull();
 expect(screen.queryByTestId('points-wallet-balance')).toBeNull();
 expect(screen.queryByTestId('redeem-reward-'+offerId)).toBeNull();
 expect(redeemReward).toHaveBeenCalledTimes(1);
 await act(async()=>{heldVerification=undefined;releaseVerification(verified);});
 expect(await screen.findByText('Resgate pendente de confirmação')).toBeTruthy();
 expect(await screen.findByTestId('points-wallet-balance')).toHaveTextContent('7 pontos');
 expect(await screen.findByTestId('redemption-card-'+redemptionId)).toBeTruthy();
 expect(screen.getByTestId('redeem-reward-'+offerId)).toBeDisabled();
 // Even a matching old success cannot settle or mutate the newly scoped intent.
 if(scenario==='sucesso tardio após nova autorização'){
  await act(async()=>{release({ok:true,data:{redemption,balance}});});
  expect(screen.getByTestId('reward-redeem-confirmation')).toBeTruthy();
  expect(screen.queryByText('Resgate registrado!')).toBeNull();
 }
 expect(redeemReward).toHaveBeenCalledTimes(1);
 expect(createId).toHaveBeenCalledTimes(1);
 await press('Consultar resgate');
 await waitFor(()=>expect(redeemReward).toHaveBeenCalledTimes(2));
 expect(redeemReward.mock.calls.map(call=>call[0])).toEqual([expected,expected]);
 expect(createId).toHaveBeenCalledTimes(1);
 await waitFor(()=>expect(screen.queryByTestId('reward-redeem-confirmation')).toBeNull());
 expect(await screen.findByText('Resgate registrado!')).toBeTruthy();
 expect(await screen.findByTestId('points-wallet-balance')).toHaveTextContent('7 pontos');
 expect(screen.getAllByTestId('redemption-card-'+redemptionId)).toHaveLength(1);
 await press('Histórico de pontos');
 expect(within(await screen.findByTestId('points-history-entry-'+entryId)).getByText('-5 pontos',{exact:true})).toBeTruthy();
 expect(screen.getAllByTestId('points-history-entry-'+entryId)).toHaveLength(1);
});
