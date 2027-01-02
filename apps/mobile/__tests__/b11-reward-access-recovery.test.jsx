import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent,waitFor,act} from '@testing-library/react-native';
import {UIProvider} from '@hackathon/ui';
import {AccessRouteBoundary,FamilyAccessProvider,NavigationProvider,ChildRewardsScreen,GuardianRewardsScreen} from '@hackathon/presentation';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const familyId=id(1),childId=id(2),operationKey=id(3),entryId=id(4);
const now='2027-01-01T03:00:00.123456Z';
const unavailable=async()=>({ok:false,error:'unavailable'});
const ok=data=>({ok:true,data});
const forbidden={ok:false,error:'forbidden'};
const offer=n=>({id:id(100+n),familyId,title:'Recompensa '+n,description:null,iconKey:'star',cost:'5',version:'1',createdAt:now,archivedAt:null});
const redemption=n=>({id:id(200+n),rewardId:id(100+n),familyId,childId,operationKey:id(300+n),offerVersion:'1',title:'Resgate '+n,
 cost:'5',actorId:childId,actorName:'Criança',redeemedAt:now,status:'redeemed',fulfilledAt:null,fulfilledById:null,fulfilledByName:null});
const credit={kind:'credit',id:entryId,occurrenceId:id(5),amount:'12',actorId:childId,title:'Atividade',createdAt:now};
const nav={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
function portWith(overrides={}){
 return {subscribeIdentityChange:()=>()=>{},getContext:async()=>ok({kind:'child',profile:{id:childId,displayName:'Criança',avatarKey:'star'},
  family:{id:familyId,name:'Exemplo'}}),signOut:unavailable,
  submitMyTask:unavailable,approveTask:unavailable,completeForChild:unavailable,
  getPointsWallet:jest.fn(async input=>{expect(input).toEqual({childId});return ok({childId,balance:'12'});}),
  getPointsHistory:jest.fn(async input=>{expect(input.childId).toBe(childId);return ok({childId,entries:[credit]});}),
  listRewards:jest.fn(async input=>{expect(input.familyId).toBe(familyId);return ok({familyId,rewards:[offer(1)]});}),
  listRewardRedemptions:jest.fn(async input=>{expect(input).toMatchObject({familyId,childId});return ok({familyId,childId,redemptions:[redemption(1)]});}),
  redeemReward:unavailable,saveReward:unavailable,archiveReward:unavailable,fulfillReward:unavailable,...overrides};
}
async function mount(port,createOperationId=jest.fn(()=>operationKey),guardian=false){
 return render(<UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture" active>
  <AccessRouteBoundary route={guardian?'guardian':'child'}>{guardian?<GuardianRewardsScreen createOperationId={createOperationId}/>:<ChildRewardsScreen createOperationId={createOperationId}/>}</AccessRouteBoundary>
 </FamilyAccessProvider></NavigationProvider></UIProvider>);
}
async function press(name){
 const button=await screen.findByRole('button',{name},{timeout:5000});
 await waitFor(()=>expect(button).toBeEnabled());
 await fireEvent.press(button);
}
function expectConcealed(){
 expect(screen.queryByTestId('points-wallet-balance')).toBeNull();
 expect(screen.queryByTestId('points-history-list')).toBeNull();
 expect(screen.queryByTestId('points-history-toggle')).toBeNull();
 expect(screen.queryByTestId('reward-redeem-confirmation')).toBeNull();
 expect(screen.queryByTestId('reward-catalog-heading')).toBeNull();
 expect(screen.queryByTestId('redeem-reward-'+offer(1).id)).toBeNull();
 expect(screen.queryByTestId('redemption-card-'+redemption(1).id)).toBeNull();
}
test('negativa de resgate oculta carteira e histórico até verificar novamente todos os acessos',async()=>{
 let redemptionReadDenied=false,initialDenied=false,holdProbe=false,releaseProbe;
 const createId=jest.fn(()=>operationKey);
 const port=portWith({
  listRewards:jest.fn(async input=>{expect(input.familyId).toBe(familyId);return ok({familyId,rewards:[offer(1)]});}),
  listRewardRedemptions:jest.fn(async input=>{
   expect(input).toMatchObject({familyId,childId});
   if(redemptionReadDenied)return forbidden;
   if(holdProbe&&input.limit===1)return new Promise(resolve=>{releaseProbe=resolve;});
   return ok({familyId,childId,redemptions:[redemption(1)]});
  }),
  redeemReward:jest.fn(async input=>{
   expect(input).toEqual({familyId,childId,rewardId:offer(1).id,operationKey,expectedVersion:'1',expectedCost:'5'});
   if(initialDenied)return {ok:false,error:'unavailable'};
   initialDenied=true;redemptionReadDenied=true;return forbidden;
  }),
 });
 await mount(port,createId);
 expect(await screen.findByTestId('points-wallet-balance')).toHaveTextContent('12 pontos');
 await press('Histórico de pontos');
 expect(await screen.findByTestId('points-history-entry-'+entryId)).toBeTruthy();
 await press('Resgatar Recompensa 1');
 await press('Resgatar');
 await waitFor(expectConcealed);
 expect(port.redeemReward).toHaveBeenCalledTimes(1);
 const catalogCalls=port.listRewards.mock.calls.length,walletCalls=port.getPointsWallet.mock.calls.length;
 const historyCalls=port.getPointsHistory.mock.calls.length,redemptionCalls=port.listRewardRedemptions.mock.calls.length;
 await press('Tentar acesso aos pontos novamente');
 await waitFor(()=>expect(port.getPointsWallet.mock.calls.length).toBeGreaterThan(walletCalls));
 await waitFor(()=>expect(port.listRewards.mock.calls.slice(catalogCalls).some(([input])=>input.limit===1)).toBe(true));
 await waitFor(()=>expect(port.getPointsHistory.mock.calls.slice(historyCalls).some(([input])=>input.limit===1)).toBe(true));
 await waitFor(()=>expect(port.listRewardRedemptions.mock.calls.slice(redemptionCalls).some(([input])=>input.limit===1)).toBe(true));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Tentar acesso aos pontos novamente'})).toBeEnabled());
 expectConcealed(); // Wallet, points history and catalog success cannot clear remaining redemption denial.
 redemptionReadDenied=false;holdProbe=true;
 await press('Tentar acesso aos pontos novamente');
 await waitFor(()=>expect(releaseProbe).toEqual(expect.any(Function)));
 expectConcealed(); // No visibility before the last authorized response arrives.
 expect(port.redeemReward).toHaveBeenCalledTimes(1);
 await act(async()=>{holdProbe=false;releaseProbe(ok({familyId,childId,redemptions:[redemption(1)]}));});
 expect(await screen.findByTestId('points-wallet-balance')).toHaveTextContent('12 pontos');
 expect(await screen.findByText('Resgate pendente de confirmação')).toBeTruthy();
 expect(screen.getByTestId('redeem-reward-'+offer(1).id)).toBeDisabled();
 await press('Histórico de pontos');
 expect(await screen.findByTestId('points-history-entry-'+entryId)).toBeTruthy();
 expect(port.redeemReward).toHaveBeenCalledTimes(1); // no automatic resend
 expect(createId).toHaveBeenCalledTimes(1);
 await press('Consultar resgate');
 await waitFor(()=>expect(port.redeemReward).toHaveBeenCalledTimes(2));
 expect(port.redeemReward.mock.calls[0][0]).toEqual(port.redeemReward.mock.calls[1][0]);
 expect(createId).toHaveBeenCalledTimes(1);
});
test.each(['catálogo infantil','resgates','catálogo do responsável'])('nova tentativa de paginação recupera exatamente a página de %s que falhou',async(kind)=>{
 let nextAllowed=false;
 const guardian=kind==='catálogo do responsável',catalog=kind!=='resgates';
 const initial=Array.from({length:20},(_,i)=>catalog?offer(20-i):redemption(20-i));
 const extra=catalog?offer(0):redemption(0);
 const list=jest.fn(async input=>{
  expect(input.familyId).toBe(familyId);
  if(!catalog)expect(input.childId).toBe(childId);
  if(input.before&&!nextAllowed)return {ok:false,error:'unavailable'};
  return catalog?ok({familyId,rewards:input.before?[extra]:initial}):
   ok({familyId,childId,redemptions:input.before?[extra]:initial});
 });
 const port=portWith(catalog?{listRewards:list}:{listRewardRedemptions:list});
 if(guardian)port.getContext=async()=>ok({kind:'guardian',profile:{id:id(9),displayName:'Responsável'},families:[{id:familyId,name:'Exemplo',timezone:'America/Sao_Paulo',children:[]}]});
 await mount(port,undefined,guardian);
 const label=catalog?'Ver mais recompensas':'Ver mais resgates';
 const cursor=catalog?{createdAt:now,id:initial[19].id}:{redeemedAt:now,id:initial[19].id};
 await press(label);
 const errorText=catalog?'Não foi possível consultar as recompensas.':'Não foi possível consultar os resgates.';
 await waitFor(()=>expect(screen.getByText(errorText)).toBeTruthy(),{timeout:5000});
 expect(list.mock.calls.filter(([input])=>input.before).length).toBeGreaterThan(0);
 for(const [input] of list.mock.calls.filter(([input])=>input.before))expect(input.before).toEqual(cursor);
 const firstPageCount=list.mock.calls.filter(([input])=>!input.before).length;
 const callsBeforeRetry=list.mock.calls.length;
 nextAllowed=true;
 await press('Tentar novamente');
 const itemPrefix=catalog?'reward-card-':'redemption-card-';
 const extraID=itemPrefix+extra.id;
 expect(await screen.findByTestId(extraID)).toBeTruthy();
 expect(list.mock.calls.slice(callsBeforeRetry).map(([input])=>input.before)).toEqual([cursor]);
 expect(list.mock.calls.filter(([input])=>!input.before)).toHaveLength(firstPageCount);
 const originalID=itemPrefix+initial[0].id;
 expect(screen.getByTestId(originalID)).toBeTruthy();
},10000);
test('negativa de próxima página aciona bloqueio de acesso em vez de retry genérico',async()=>{
 const port=portWith({listRewards:jest.fn(async input=>input.before?forbidden:ok({familyId,rewards:Array.from({length:20},(_,i)=>offer(i+1))}))});
 await mount(port);
 await press('Histórico de pontos');
 expect(await screen.findByTestId('points-history-entry-'+entryId)).toBeTruthy();
 await press('Ver mais recompensas');
 await waitFor(expectConcealed);
 expect(screen.queryByRole('button',{name:'Tentar novamente'})).toBeNull();
 expect(screen.getByRole('button',{name:'Tentar acesso aos pontos novamente'})).toBeEnabled();
});
