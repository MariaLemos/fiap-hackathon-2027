'use client';
import { useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { AccessError } from '@hackathon/core';
import { AccessNotice,Feedback,RoutineAction,RoutineBox,RoutineRow,RoutineText,brand } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { accessErrorMessage } from '../access-views/access-error-message';
export function OverlapPreference({profileId}:{profileId:string}){
 const {taskGroups,epoch}=useFamilyAccess(),client=useQueryClient();
 const key=['task-group-overlap',epoch,profileId] as const;
 const query=useQuery({queryKey:key,queryFn:async()=>{if(!taskGroups)throw Error('unavailable');const result=await taskGroups.getMyTaskOverlapPreference();if(!result.ok)throw Error(result.error);return result.data;},gcTime:0});
 const [pending,setPending]=useState(false),[error,setError]=useState<AccessError>();const lock=useRef(false);
 const choose=async(allowOverlap:boolean)=>{if(lock.current||!taskGroups||!query.isSuccess||query.data.allowOverlap===allowOverlap)return;lock.current=true;setPending(true);setError(undefined);
  try{const result=await taskGroups.setMyTaskOverlapPreference({allowOverlap});if(!result.ok)setError(result.error);await client.invalidateQueries({queryKey:key,exact:true});}
  catch{setError('unavailable');}finally{lock.current=false;setPending(false);}};
 return <RoutineBox>
  <RoutineText heading bold size={18}>Repetição de atividades</RoutineText>
  <RoutineText size={14} color={brand.muted}>Esta preferência vale para você como responsável. Permite reutilizar tarefas individuais em grupos para a mesma criança e data. Mudanças não alteram programações existentes; uma execução nunca gera pontos duas vezes.</RoutineText>
  {query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:query.isPending?<Feedback state="loading"/>:
   <RoutineRow gap={8} wrap>
    <RoutineAction flex kind="segment" selected={query.data.allowOverlap} disabled={pending||query.isFetching} label="Permitir repetição" onPress={()=>{void choose(true);}}/>
    <RoutineAction flex kind="segment" selected={!query.data.allowOverlap} disabled={pending||query.isFetching} label="Evitar repetição" onPress={()=>{void choose(false);}}/>
   </RoutineRow>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
 </RoutineBox>;
}
