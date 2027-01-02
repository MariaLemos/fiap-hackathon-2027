'use client';
import { useCallback,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessError,Reward } from '@hackathon/core';
import { accessErrorMessage } from '../access-views/access-error-message';
import { matchesRedeemOutcome,type RewardIntentMemory,type RewardIntentScope } from './redeem-intent';

type Notice={kind:'info'|'error'|'success';message:string};
export function useRedeemReward({scope,memory,createOperationId,onHardDenial,authorized}:{
 scope:RewardIntentScope;memory:RewardIntentMemory;createOperationId:()=>string;onHardDenial:()=>void;authorized:boolean;
}){
 const queryClient=useQueryClient();
 const mounted=useRef(false),authorizedRef=useRef(authorized),confirmLock=useRef(false),selectedRef=useRef<Reward | undefined>(undefined);
 const [selected,setSelected]=useState<Reward>(),[busy,setBusy]=useState(false);
 const [notice,setNotice]=useState<Notice>();
 const [hidePending,setHidePending]=useState(false);
 const getSnapshot=useCallback(()=>memory.get(scope),[memory,scope]);
 const pending=useSyncExternalStore(memory.subscribe,getSnapshot,()=>undefined);
 useLayoutEffect(()=>{memory.activate(scope);},[memory,scope]);
 useLayoutEffect(()=>{authorizedRef.current=authorized;},[authorized]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;authorizedRef.current=false;};},[]);
 const clearSelection=useCallback(()=>{selectedRef.current=undefined;setSelected(undefined);setNotice(undefined);},[]);
 const invalidate=useCallback(async()=>{
  await Promise.all([
   queryClient.invalidateQueries({queryKey:['points-wallet',scope.epoch,scope.profileId,scope.familyId,scope.childId],exact:true}),
   queryClient.invalidateQueries({queryKey:['points-wallet',scope.epoch,scope.profileId,scope.familyId,scope.childId,'history'],exact:true}),
   queryClient.invalidateQueries({queryKey:['reward-redemptions',scope.epoch,scope.profileId,scope.familyId,scope.childId],exact:true}),
   queryClient.invalidateQueries({queryKey:['rewards',scope.epoch,scope.profileId,scope.familyId,scope.role],exact:true}),
  ]);
 },[queryClient,scope]);
 const choose=(offer:Reward)=>{
  if(!authorizedRef.current||confirmLock.current)return;
  setNotice(undefined);setHidePending(false);
  if(memory.get(scope)){selectedRef.current=undefined;setSelected(undefined);setNotice({kind:'info',message:'Há um resgate pendente. Confira antes de continuar.'});return;}
  selectedRef.current=offer;setSelected(offer);
 };
 const reopen=()=>{if(!authorizedRef.current||confirmLock.current)return;setHidePending(false);setNotice(undefined);};
 const cancel=()=>{
  if(confirmLock.current)return;
  const current=memory.get(scope);
  if(current?.phase==='submitting')return;
  if(current?.phase==='ready')memory.settle(scope,current.input.operationKey);
  // An unknown transport is not cancellation. Preserve its original key.
  if(current?.phase==='unknown')setHidePending(true);
  clearSelection();
 };
 const explain=(error:AccessError)=>error==='conflict'
  ?'A recompensa mudou ou o resgate não corresponde à solicitação. Confira o catálogo e o histórico.'
  :accessErrorMessage(error);
 async function confirm(){
  if(!mounted.current||!authorizedRef.current||confirmLock.current)return;
  confirmLock.current=true;setBusy(true);
  let key:string|undefined;
  try{
   let intent=memory.get(scope);
   if(!intent){
    const offer=selectedRef.current;if(!offer)return;
    const begun=memory.begin(scope,offer,createOperationId);
    if(!begun.ok){if(mounted.current)setNotice({kind:'error',message:begun.reason==='id_unavailable'?
     'Não foi possível preparar um resgate seguro neste dispositivo.':'Confira o acesso antes de resgatar.'});return;}
    intent=begun.intent;
   }
   key=intent.input.operationKey;
   const input=memory.take(scope,key);if(!input)return;
   if(mounted.current){setNotice(undefined);setHidePending(false);}
   const result=await scope.port.redeemReward(input);
   if(result.ok){
    if(!matchesRedeemOutcome(scope,input,result.data)){
     if(memory.markUnknown(scope,key)&&mounted.current)setNotice({kind:'error',message:'Não foi possível confirmar a identidade do resgate. Consulte a mesma operação.'});
     return;
    }
    // Retire the unsent selection synchronously before releasing the key.
    // Keep the ref lock held through refresh so a delayed press cannot mint another key.
    selectedRef.current=undefined;
    if(memory.settle(scope,key)){
     if(mounted.current){setSelected(undefined);setNotice({kind:'success',message:'Resgate registrado!'});}
     await invalidate();
    }
    return;
   }
   if(result.error==='insufficient_points'||result.error==='conflict'||result.error==='validation_error'){
    selectedRef.current=undefined;
    if(memory.settle(scope,key)){
     if(mounted.current){setSelected(undefined);setNotice({kind:'error',message:explain(result.error)});}
     await invalidate();
    }
    return;
   }
   if(memory.markUnknown(scope,key)&&mounted.current){
    setNotice({kind:'error',message:explain(result.error)});
    if(result.error==='forbidden'||result.error==='unauthorized'||result.error==='invalid_state')onHardDenial();
   }
  }catch{
   if(key&&memory.markUnknown(scope,key)&&mounted.current)setNotice({kind:'error',message:'Confira a conexão e consulte o resgate novamente.'});
  }finally{confirmLock.current=false;if(mounted.current)setBusy(false);}
 }
 const confirmation=!authorized?undefined:pending&&!hidePending?{title:pending.title,cost:pending.input.expectedCost,unknown:pending.phase==='unknown',busy:busy||pending.phase==='submitting'}
  :selected?{title:selected.title,cost:selected.cost,unknown:false,busy}:undefined;
 return {choose,reopen,cancel,confirm,clearSelection,confirmation,notice,pending,busy};
}
