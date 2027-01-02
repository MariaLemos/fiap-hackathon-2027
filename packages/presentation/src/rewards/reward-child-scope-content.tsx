'use client';
import { useCallback,useEffect,useLayoutEffect,useRef,useState } from 'react';
import type { RewardRedemption } from '@hackathon/core';
import { useQueryClient } from '@tanstack/react-query';
import { AccessNotice,Button,Card,Heading,RoutineRow,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { hardPointsDenial } from '../completion/points-access-denial';
import { accessErrorMessage } from '../access-views/access-error-message';
import { formatPoints } from '../completion/points-history-format';
import type { RewardIntentMemory,RewardIntentScope } from './redeem-intent';
import { useRedeemReward } from './use-redeem-reward';
import { rewardRedemptionsKey,useRewardCatalog,useRewardRedemptions } from './use-reward-queries';
import { RewardCard } from './reward-card';
import { RewardRedemptionCard } from './reward-redemption-card';
import { RewardRedeemConfirmation } from './reward-redeem-confirmation';

export function RewardChildScopeContent({scope,memory,balance,childName,createOperationId,timezone,onRewardDenial}:{
 scope:RewardIntentScope;memory:RewardIntentMemory;balance:string;childName:string;createOperationId:()=>string;timezone?:string;onRewardDenial:()=>void;
}){
 const [blocked,setBlocked]=useState(false);
 const [delivery,setDelivery]=useState<RewardRedemption>(),[deliveryBusy,setDeliveryBusy]=useState(false),[deliveryNotice,setDeliveryNotice]=useState<string>();
 const deliveryLock=useRef(false),mounted=useRef(false),deliveryConfirmRef=useRef<{focus?:()=>void}|null>(null);
 const focusReturn=useRef<{id:string;origin:Element|null}|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const queryClient=useQueryClient();
 // Hide all data during authorization uncertainty; retain an unknown key only in
 // the same provider owner. A retired identity is cleared by the provider.
 const onHardDenial=useCallback(()=>{setBlocked(true);onRewardDenial();},[onRewardDenial]);
 const catalog=useRewardCatalog(scope,!blocked),history=useRewardRedemptions(scope,!blocked);
 const denied=(catalog.isError&&hardPointsDenial(catalog.error))||(history.isError&&hardPointsDenial(history.error));
 useLayoutEffect(()=>{if(denied)onHardDenial();},[denied,onHardDenial]);
 const ready=!blocked&&!denied&&catalog.isSuccess&&history.isSuccess&&!catalog.isFetching&&!history.isFetching;
 const flow=useRedeemReward({scope,memory,createOperationId,onHardDenial,authorized:ready});
 useLayoutEffect(()=>{if(blocked||denied){focusReturn.current=null;flow.clearSelection();setDelivery(undefined);setDeliveryNotice(undefined);}},[blocked,denied,flow.clearSelection]);
 const guardian=scope.role==='guardian';
 const rememberFocus=(id:string)=>{if(typeof document!=='undefined')focusReturn.current={id,origin:document.activeElement};};
 useEffect(()=>{
  if(delivery&&ready&&typeof document!=='undefined')deliveryConfirmRef.current?.focus?.();
 },[delivery,ready]);
 useEffect(()=>{
  const target=focusReturn.current;
  if(!target||flow.confirmation||delivery||flow.busy||!ready||typeof document==='undefined')return;
  const focused=document.activeElement;
  if(focused!==document.body&&focused!==target.origin){focusReturn.current=null;return;}
  focusReturn.current=null;
  const button=document.querySelector<HTMLElement>('[data-testid="'+target.id+'"]');
  if(button&&button.getAttribute('aria-disabled')!=='true'&&!button.hasAttribute('disabled'))button.focus();
  else document.querySelector<HTMLElement>('[data-testid="reward-catalog-heading"]')?.focus();
 },[flow.confirmation,delivery,flow.busy,ready]);
 async function deliver(){
  if(!guardian||!ready||!delivery||deliveryLock.current)return;
  deliveryLock.current=true;setDeliveryBusy(true);setDeliveryNotice(undefined);
  try{
   const result=await scope.port.fulfillReward({familyId:scope.familyId,childId:scope.childId,redemptionId:delivery.id});
   if(result.ok){if(mounted.current)setDelivery(undefined);await queryClient.invalidateQueries({queryKey:rewardRedemptionsKey(scope),exact:true});}
   else if(mounted.current){
    if(result.error==='forbidden'||result.error==='unauthorized'||result.error==='invalid_state')onHardDenial();
    else setDeliveryNotice(accessErrorMessage(result.error));
   }
  }catch{if(mounted.current)setDeliveryNotice('Não foi possível confirmar a entrega. Consulte o mesmo registro e tente novamente.');}
  finally{deliveryLock.current=false;if(mounted.current)setDeliveryBusy(false);}
 }
 // Parent owns the retry for the entire wallet/reward scope; never expose a
 // second retry path capable of restoring only one side.
 if(blocked||denied)return <AccessNotice kind="error">Não foi possível confirmar seu acesso às recompensas.</AccessNotice>;
 const rewards=catalog.data?.pages.flatMap(page=>page.rewards)??[];
 const redemptions=history.data?.pages.flatMap(page=>page.redemptions)??[];
 return <RoutineStack gap={16}>
  <Heading level={2} size={22} testID="reward-catalog-heading" programmaticFocus>{guardian?'Resgatar para '+childName:'Escolha uma recompensa'}</Heading>
  {ready&&flow.notice&&!flow.confirmation&&<AccessNotice kind={flow.notice.kind}>{flow.notice.message}</AccessNotice>}
  {ready&&flow.pending&&!flow.confirmation&&<Button variant="secondary" onPress={flow.reopen}>Consultar resgate pendente</Button>}
  {flow.confirmation&&<RewardRedeemConfirmation title={flow.confirmation.title} cost={flow.confirmation.cost} childName={childName}
    pending={flow.confirmation.busy} unknown={flow.confirmation.unknown} notice={flow.notice?.message} focusOnOpen={!flow.confirmation.unknown&&Boolean(focusReturn.current)}
    onConfirm={()=>{void flow.confirm();}} onCancel={flow.cancel}/>}
  {catalog.isError?<RoutineStack gap={8}><AccessNotice kind="error">Não foi possível consultar as recompensas.</AccessNotice>
    <Button variant="secondary" disabled={catalog.isFetching} onPress={()=>{void(catalog.isFetchNextPageError?catalog.fetchNextPage():catalog.refetch());}}>Tentar novamente</Button></RoutineStack>:
   catalog.isPending?<AccessNotice kind="info">Consultando recompensas…</AccessNotice>:
   <RoutineStack gap={12}>
    {rewards.length===0?<RoutineText color={brand.muted}>Seu responsável ainda não cadastrou recompensas.</RoutineText>:
     rewards.map(reward=>{
       const shortfall=BigInt(reward.cost)-BigInt(balance);
       return <RewardCard key={reward.id} reward={reward}
        notice={shortfall>0n?<RoutineText size={14} color={brand.muted}>Faltam {formatPoints(shortfall.toString())} pontos.</RoutineText>:undefined}
        actions={<Button variant="primary" disabled={!ready||flow.busy||shortfall>0n||Boolean(flow.pending)||Boolean(flow.confirmation)||Boolean(delivery)}
          label={'Resgatar '+reward.title} testID={'redeem-reward-'+reward.id} onPress={()=>{rememberFocus('redeem-reward-'+reward.id);flow.choose(reward);}}>Resgatar</Button>}/>;
     })}
    {catalog.hasNextPage&&<Button variant="secondary" disabled={catalog.isFetching} onPress={()=>{void catalog.fetchNextPage();}}>Ver mais recompensas</Button>}
   </RoutineStack>}
  <Heading level={2} size={22}>{guardian?'Resgates da criança':'Meus resgates'}</Heading>
  {guardian&&ready&&delivery&&<Card gap={12} testID="confirm-reward-fulfillment">
    <Heading size={18} level={3}>Confirmar entrega</Heading>
    <RoutineText>{delivery.title} · {childName}. Os pontos não serão alterados.</RoutineText>
    {deliveryNotice&&<AccessNotice kind="error">{deliveryNotice}</AccessNotice>}
    <RoutineRow gap={8} wrap>
     <Button variant="primary" flex disabled={deliveryBusy} testID="confirm-reward-fulfillment-submit" focusRef={instance=>{deliveryConfirmRef.current=instance as {focus?:()=>void}|null;}} onPress={()=>{void deliver();}}>{deliveryBusy?'Confirmando…':'Confirmar entrega'}</Button>
     <Button variant="secondary" flex disabled={deliveryBusy} onPress={()=>{setDelivery(undefined);setDeliveryNotice(undefined);}}>Voltar</Button>
    </RoutineRow>
   </Card>}
  {history.isError?<RoutineStack gap={8}><AccessNotice kind="error">Não foi possível consultar os resgates.</AccessNotice>
    <Button variant="secondary" disabled={history.isFetching} onPress={()=>{void(history.isFetchNextPageError?history.fetchNextPage():history.refetch());}}>Tentar novamente</Button></RoutineStack>:
   history.isPending?<AccessNotice kind="info">Consultando resgates…</AccessNotice>:
   <RoutineStack gap={12}>
    {redemptions.length===0?<RoutineText color={brand.muted}>Nenhuma recompensa resgatada ainda.</RoutineText>:
     redemptions.map(redemption=><RewardRedemptionCard key={redemption.id} redemption={redemption} profileId={scope.profileId} timezone={timezone}
      actions={guardian&&redemption.status==='redeemed'?<Button variant="secondary" disabled={!ready||flow.busy||Boolean(delivery)||Boolean(flow.pending)||Boolean(flow.confirmation)}
       label={'Registrar entrega de '+redemption.title} testID={'fulfill-reward-'+redemption.id} onPress={()=>{rememberFocus('fulfill-reward-'+redemption.id);setDelivery(redemption);setDeliveryNotice(undefined);}}>Registrar entrega</Button>:undefined}/>)}
    {history.hasNextPage&&<Button variant="secondary" disabled={history.isFetching} onPress={()=>{void history.fetchNextPage();}}>Ver mais resgates</Button>}
   </RoutineStack>}
 </RoutineStack>;
}
