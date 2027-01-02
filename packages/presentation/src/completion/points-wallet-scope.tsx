'use client';
import { useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { TaskCompletionPort } from '@hackathon/core';
import { AccessNotice,Button,Card,Heading,RoutineRow,RoutineFlex,RoutineIconTile,RoutineText,brand } from '@hackathon/ui';
import { PointsHistoryPanel } from './points-history-panel';
import { formatPoints } from './points-history-format';
import { hardPointsDenial } from './points-access-denial';

export function PointsWalletScope({epoch,profileId,familyId,childId,timezone,guardian,taskCompletion,renderAuthorized}:{epoch:number;profileId:string;familyId:string;childId:string;timezone?:string;guardian:boolean;taskCompletion:TaskCompletionPort;renderAuthorized?:(panel:ReactNode,balance:string|undefined)=>ReactNode}){
 const client=useQueryClient(),key=['points-wallet',epoch,profileId,familyId,childId] as const;
 const [historyDenied,setHistoryDenied]=useState(false),[walletBlocked,setWalletBlocked]=useState(false),[retrying,setRetrying]=useState(false),retryLock=useRef(false);
 const lastBalance=useRef<string|undefined>(undefined),onHistoryDenial=useCallback(()=>setHistoryDenied(true),[]);
 const query=useQuery({queryKey:key,queryFn:async()=>{const r=await taskCompletion.getPointsWallet({childId});if(!r.ok)throw Error(r.error);if(r.data.childId!==childId)throw Error('unavailable');return r.data;},
  gcTime:0,refetchInterval:historyDenied||walletBlocked||retrying?false:60000,refetchIntervalInBackground:false});
 const walletDenied=query.isError&&hardPointsDenial(query.error);
 useLayoutEffect(()=>{if(walletDenied)setWalletBlocked(true);},[walletDenied]);
 const balance=query.isSuccess?query.data.balance:undefined;
 // Poll only the balance. Refetch an open history when a new authorized
 // balance actually differs, not every minute or on history's own updates.
 useEffect(()=>{
  if(balance===undefined)return;
  const previous=lastBalance.current;lastBalance.current=balance;
  if(previous!==undefined&&previous!==balance)void client.invalidateQueries({queryKey:['points-wallet',epoch,profileId,familyId,childId,'history'],exact:true});
 },[balance,client,epoch,profileId,familyId,childId]);
 const blocked=walletDenied||walletBlocked||historyDenied;
 async function retryAccess(){
  if(retryLock.current)return;
  retryLock.current=true;setRetrying(true);
  try{
   const fresh=await query.refetch();
   if(!fresh.isSuccess||fresh.data.childId!==childId)return;
   // An authorized wallet response alone cannot clear a history denial.
   if(historyDenied){
    const check=await taskCompletion.getPointsHistory({childId,limit:1});
    if(!check.ok||check.data.childId!==childId)return;
   }
   // A newer wallet denial during the history probe must win.
   if(client.getQueryState(key)?.status!=='success')return;
   setHistoryDenied(false);setWalletBlocked(false);
  }catch{/* Remain fail-closed; the explicit access retry stays available. */}
  finally{retryLock.current=false;setRetrying(false);}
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
 return renderAuthorized?renderAuthorized(panel,!blocked&&query.isSuccess?balance:undefined):panel;
}
