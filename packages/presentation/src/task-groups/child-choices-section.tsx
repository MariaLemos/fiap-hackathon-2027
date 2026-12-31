'use client';
import { useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { AccessError,GroupChoice,Result } from '@hackathon/core';
import { AccessNotice,RoutineAction,RoutineStack,RoutineText } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { accessErrorMessage } from '../access-views/access-error-message';
import { GroupCard } from './group-card';
export function ChildChoicesSection(){
 const {state,epoch,taskGroups}=useFamilyAccess(),client=useQueryClient(),navigation=useAppNavigation();
 const context=state.status==='ready'&&state.context.kind==='child'?state.context:undefined;
 const key=['task-groups-child',epoch,context?.profile.id,context?.family.id] as const;
 const query=useQuery({queryKey:key,enabled:Boolean(taskGroups&&context),queryFn:async()=>{
  if(!taskGroups)throw new Error('unavailable');const result=await taskGroups.getMyChoices();if(!result.ok)throw new Error(result.error);return result.data;
 },gcTime:0,refetchInterval:60000,refetchIntervalInBackground:false});
 const [busy,setBusy]=useState(false),[error,setError]=useState<AccessError>();const lock=useRef(false);
 async function mutate(operation:()=>Promise<Result<GroupChoice>>){
  if(lock.current||!taskGroups||!context)return;
  lock.current=true;setBusy(true);setError(undefined);
  try{
   const result=await operation();
   if(!result.ok)setError(result.error);
   // Always re-read after mutation, including conflict; never show guessed selection.
   await client.invalidateQueries({queryKey:key,exact:true});
   await client.invalidateQueries({queryKey:['routine-day',epoch,context.profile.id,context.family.id]});
  }catch{setError('unavailable');await client.invalidateQueries({queryKey:key,exact:true});}finally{lock.current=false;setBusy(false);}
 }
 if(!context||!taskGroups)return null;
 const groups=query.isError?[]:query.data?.groups??[];
 if(query.isSuccess&&!groups.length&&!error)return null;
 return <RoutineStack gap={12} testID="child-choices-section">
  <RoutineText heading bold size={22}>Eu escolho</RoutineText>
  {query.isError?<><AccessNotice kind="error">Não foi possível consultar suas escolhas.</AccessNotice><RoutineAction label="Atualizar escolhas" icon="refresh" onPress={()=>{void query.refetch();}} disabled={query.isFetching}/></>:query.isPending?<AccessNotice kind="info">Buscando escolhas de hoje…</AccessNotice>:null}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
  {groups.map(group=><GroupCard key={group.id} group={group} busy={busy||query.isFetching}
    onChoose={itemId=>{void mutate(()=>taskGroups.chooseMyGroupItem({groupOccurrenceId:group.id,itemId,expectedSelectedItemId:group.selectedItemId}));}}
    onReorder={orderedItemIds=>{void mutate(()=>taskGroups.reorderMyGroup({groupOccurrenceId:group.id,orderedItemIds}));}}
    onOpen={id=>navigation.push(routes.task(id))}/>)}
 </RoutineStack>;
}
