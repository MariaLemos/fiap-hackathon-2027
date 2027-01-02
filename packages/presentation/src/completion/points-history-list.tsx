'use client';
import { useLayoutEffect } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { HistoryCursor } from '@hackathon/core';
import { AccessNotice,Button,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { PointsHistoryEntry } from './points-history-entry';
import { hardPointsDenial } from './points-access-denial';
const PAGE_SIZE=20;
export function PointsHistoryList({familyId,childId,profileId,timezone,onHardDenial}:{familyId:string;childId:string;profileId:string;timezone?:string;onHardDenial:()=>void}){
 const {state,epoch,taskCompletion}=useFamilyAccess();
 const context=state.status==='ready'?state.context:null;
 const allowed=context?.kind==='child'?context.profile.id===profileId&&profileId===childId&&context.family.id===familyId:
  context?.kind==='guardian'&&context.profile.id===profileId&&context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===childId));
 const query=useInfiniteQuery({
  queryKey:['points-wallet',epoch,profileId,familyId,childId,'history'],
  enabled:Boolean(allowed&&taskCompletion),gcTime:0,
  initialPageParam:undefined as HistoryCursor|undefined,
  queryFn:async({pageParam})=>{
   if(!allowed||!taskCompletion)throw Error('forbidden');
   const result=await taskCompletion.getPointsHistory({childId,limit:PAGE_SIZE,...(pageParam?{before:pageParam}:{})});
   if(!result.ok)throw Error(result.error);
   if(result.data.childId!==childId)throw Error('unavailable');
   return result.data;
  },
  getNextPageParam:lastPage=>{
   if(lastPage.entries.length<PAGE_SIZE)return undefined;
   const last=lastPage.entries[lastPage.entries.length-1];
   return {createdAt:last.createdAt,id:last.id};
  },
 });
 // A scoped denial from either endpoint must retire the visible wallet/history together.
 useLayoutEffect(()=>{if(query.isError&&hardPointsDenial(query.error))onHardDenial();},[query.isError,query.error,onHardDenial]);
 if(!allowed||!taskCompletion)return null;
 const entries=query.data?.pages.flatMap(page=>page.entries)??[];
 return <RoutineStack gap={8} testID="points-history-list">
  <RoutineText size={14} color={brand.muted}>Pontos recebidos por atividades e usados em recompensas.</RoutineText>
  {query.isError?<><AccessNotice kind="error">Não foi possível consultar o histórico de pontos.</AccessNotice>
   <Button variant="secondary" disabled={query.isFetching} onPress={()=>{void(query.isFetchNextPageError?query.fetchNextPage():query.refetch());}}>Tentar histórico novamente</Button></>:
   query.isPending?<AccessNotice kind="info">Consultando histórico de pontos…</AccessNotice>:<>
    {entries.length===0?<RoutineText color={brand.muted}>Nenhuma movimentação de pontos registrada.</RoutineText>:entries.map(entry=><PointsHistoryEntry key={entry.id} entry={entry} childId={childId} profileId={profileId} timezone={timezone}/>)}
    {query.hasNextPage&&<Button variant="secondary" disabled={query.isFetching} onPress={()=>{void query.fetchNextPage();}}>{query.isFetchingNextPage?'Carregando…':'Ver mais movimentações'}</Button>}
    <Button variant="link" disabled={query.isFetching} onPress={()=>{void query.refetch();}}>Atualizar histórico</Button>
   </>}
 </RoutineStack>;
}
