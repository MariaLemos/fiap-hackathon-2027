'use client';
import { useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { AccessContext,TaskCompletionPort } from '@hackathon/core';
import { AccessNotice,Button,Card,Heading,RoutineRow,RoutineFlex,RoutineIconTile,RoutineText,brand } from '@hackathon/ui';
import { PointsHistoryPanel } from './points-history-panel';
import { formatPoints } from './points-history-format';
import { useFamilyAccess } from '../family-access-provider';
import { hardPointsDenial } from './points-access-denial';

export function PointsWalletScope({epoch,profileId,familyId,childId,timezone,guardian,taskCompletion,verifyRewardAccess,renderAuthorized}:{epoch:number;profileId:string;familyId:string;childId:string;timezone?:string;guardian:boolean;taskCompletion:TaskCompletionPort;verifyRewardAccess?:()=>Promise<void>;renderAuthorized?:(panel:ReactNode,balance:string|undefined,onRewardDenial:()=>void)=>ReactNode}){
 const client=useQueryClient(),{refreshForeground}=useFamilyAccess(),key=['points-wallet',epoch,profileId,familyId,childId] as const;
 const [historyDenied,setHistoryDenied]=useState(false),[walletBlocked,setWalletBlocked]=useState(false),[rewardDenied,setRewardDenied]=useState(false),[retrying,setRetrying]=useState(false),retryLock=useRef(false);
 const denialRevision=useRef(0),mounted=useRef(true),lastBalance=useRef<string|undefined>(undefined);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const onHistoryDenial=useCallback(()=>{denialRevision.current++;setHistoryDenied(true);},[]);
 const onRewardDenial=useCallback(()=>{denialRevision.current++;setRewardDenied(true);},[]);
 const query=useQuery({queryKey:key,queryFn:async()=>{const r=await taskCompletion.getPointsWallet({childId});if(!r.ok)throw Error(r.error);if(r.data.childId!==childId)throw Error('unavailable');return r.data;},
  gcTime:0,refetchInterval:historyDenied||walletBlocked||rewardDenied||retrying?false:60000,refetchIntervalInBackground:false});
 const walletDenied=query.isError&&hardPointsDenial(query.error);
 useLayoutEffect(()=>{if(walletDenied){denialRevision.current++;setWalletBlocked(true);}},[walletDenied]);
 const balance=query.isSuccess?query.data.balance:undefined;
 const blocked=walletDenied||walletBlocked||historyDenied||rewardDenied;
 // Poll only the balance. Refetch an open history when a new authorized
 // balance actually differs, not every minute or on history's own updates.
 useEffect(()=>{
  if(blocked||balance===undefined)return;
  const previous=lastBalance.current;lastBalance.current=balance;
  if(previous!==undefined&&previous!==balance)void client.invalidateQueries({queryKey:['points-wallet',epoch,profileId,familyId,childId,'history'],exact:true});
 },[blocked,balance,client,epoch,profileId,familyId,childId]);
 // The provider stores a server-verified access snapshot in this exact epoch.
 // Invalidation alone is not evidence of authorization.
 function currentFamilyAccess(){
  const contextKey=['family-access-context',epoch] as const;
  if(!mounted.current||client.getQueryState(contextKey)?.status!=='success')return false;
  const context=client.getQueryData<{context:AccessContext|null}>(contextKey)?.context;
  return guardian?context?.kind==='guardian'&&context.profile.id===profileId&&context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===childId)):
    context?.kind==='child'&&context.profile.id===profileId&&profileId===childId&&context.family.id===familyId;
 }
 async function retryAccess(){
  if(retryLock.current)return;
  retryLock.current=true;setRetrying(true);
  const revision=denialRevision.current;
  try{
   if(rewardDenied){
    if(!verifyRewardAccess)return;
    const contextKey=['family-access-context',epoch] as const;
    const previousAttempt=client.getQueryData<{attempt:number}>(contextKey)?.attempt??0;
    await refreshForeground();
    const verifiedAttempt=client.getQueryData<{attempt:number}>(contextKey)?.attempt??0;
    if(verifiedAttempt<=previousAttempt||!currentFamilyAccess())return;
   }
   const fresh=await query.refetch();
   if(!mounted.current||!fresh.isSuccess||fresh.data.childId!==childId)return;
   // A successful wallet alone cannot clear a scoped history or reward denial.
   if(historyDenied||rewardDenied){
    const check=await taskCompletion.getPointsHistory({childId,limit:1});
    if(!mounted.current||!check.ok||check.data.childId!==childId)return;
   }
   if(rewardDenied){
    if(!verifyRewardAccess)return;
    await verifyRewardAccess();
    if(!currentFamilyAccess())return;
   }
   // A newer denial during any probe must win.
   if(!mounted.current||denialRevision.current!==revision||client.getQueryState(key)?.status!=='success')return;
   if(rewardDenied){
    // Reward views are unmounted while blocked. Do not show pre-denial pages.
    client.removeQueries({queryKey:['points-wallet',epoch,profileId,familyId,childId,'history'],exact:true});
    client.removeQueries({queryKey:['rewards',epoch,profileId,familyId,guardian?'guardian':'child'],exact:true});
    client.removeQueries({queryKey:['reward-redemptions',epoch,profileId,familyId,childId],exact:true});
   }
   setHistoryDenied(false);setWalletBlocked(false);setRewardDenied(false);
  }catch{/* Remain fail-closed; the explicit access retry stays available. */}
  finally{retryLock.current=false;if(mounted.current)setRetrying(false);}
 }
 const panel=<Card testID="points-wallet" fill={brand.panelLavender} padding={12} gap={8}>
  <RoutineRow><RoutineIconTile name="star" fill={brand.honey} color={brand.primary} size={40}/><RoutineFlex><Heading level={2} size={18}>{guardian?'Pontos da criança':'Meus pontos'}</Heading>
   {blocked?<RoutineText color={brand.muted}>Acesso aos pontos precisa ser verificado novamente.</RoutineText>:
    query.isError?<RoutineText color={brand.muted}>Não foi possível consultar o saldo.</RoutineText>:query.data?<RoutineText testID="points-wallet-balance" size={24} bold color={brand.primary}>{formatPoints(query.data.balance)} pontos</RoutineText>:<RoutineText color={brand.muted}>Consultando saldo…</RoutineText>}
  </RoutineFlex></RoutineRow>
  {blocked?<><AccessNotice kind="error">Não foi possível confirmar o acesso ao saldo e ao histórico de pontos.</AccessNotice>
   <Button variant="secondary" disabled={retrying} onPress={()=>{void retryAccess();}}>Tentar acesso aos pontos novamente</Button></>:
   <>
    {query.isError&&<Button variant="secondary" onPress={()=>{void query.refetch();}}>Tentar novamente</Button>}
    <PointsHistoryPanel familyId={familyId} childId={childId} profileId={profileId} timezone={timezone} onHardDenial={onHistoryDenial}/>
   </>}
 </Card>;
 return renderAuthorized?renderAuthorized(panel,!blocked&&query.isSuccess?balance:undefined,onRewardDenial):panel;
}
