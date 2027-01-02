'use client';
import { useCallback,useLayoutEffect,useRef,useSyncExternalStore } from 'react';
import type { RewardEditorDraft } from './reward-editor-form';
import { matchesRewardCreation,type RewardCreateMemory,type RewardCreateScope } from './reward-create-intent';

export function useCreateReward({scope,memory,createOperationId,ready,onResult,onUnknown,onDenied,onConflict,onError,invalidate}:{
 scope:RewardCreateScope;memory:RewardCreateMemory;createOperationId:()=>string;ready:boolean;
 onResult:()=>void;onUnknown:()=>void;onDenied:()=>void;onConflict:()=>void;onError:(error:unknown)=>void;
 invalidate:()=>Promise<unknown>;
}){
 const mounted=useRef(false),enabled=useRef(false);
 const snapshot=useCallback(()=>memory.get(scope),[memory,scope]);
 const pending=useSyncExternalStore(memory.subscribe,snapshot,()=>undefined);
 useLayoutEffect(()=>{memory.activate(scope);mounted.current=true;return()=>{mounted.current=false;enabled.current=false;};},[scope,memory]);
 useLayoutEffect(()=>{enabled.current=ready;},[ready]);
 const invoke=async(value?:RewardEditorDraft)=>{
  if(!mounted.current||!enabled.current)return;
  let intent=memory.get(scope);
  if(value){
   if(intent)return; // An unresolved operation cannot be silently replaced.
   intent=memory.begin(scope,value,createOperationId);
   if(!intent){onError('secure_id_unavailable');return;}
  }else if(intent?.phase!=='unknown')return;
  if(!intent)return;
  const input=memory.take(scope,intent.input.rewardId);
  if(!input)return;
  try{
   const result=await scope.port.saveReward(input);
   if(result.ok&&matchesRewardCreation(input,result.data)){
    if(memory.settle(scope,input.rewardId)){if(mounted.current)onResult();await invalidate();}
    return;
   }
   if(result.ok||result.error==='unavailable'||result.error==='invalid_state'){
    if(memory.markUnknown(scope,input.rewardId)&&mounted.current){
     if(!result.ok&&result.error==='invalid_state')onDenied();else onUnknown();
    }
   }else if(result.error==='unauthorized'||result.error==='forbidden'){
    memory.retireScope(scope);if(mounted.current)onDenied();
   }else if(memory.settle(scope,input.rewardId)){
    if(mounted.current){
     if(result.error==='conflict')onConflict();else onError(result.error);
    }
    if(result.error==='conflict')await invalidate();
   }
  }catch{
   if(memory.markUnknown(scope,input.rewardId)&&mounted.current)onUnknown();
  }
 };
 return {pending,invoke};
}
