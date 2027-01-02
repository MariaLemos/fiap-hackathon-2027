'use client';
import { useEffect,useState } from 'react';
import { useQueries,useQueryClient } from '@tanstack/react-query';
import { addLocalDays,type FamilySummary,type ChildWeek } from '@hackathon/core';
import { AccessNotice,Feedback,brand,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineAction,RoutineSegment } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { weekRange } from './routine-format';
import { WeekContent } from './week-content';
import type { WeeklyTaskActionRenderer } from './task-card';
import { WeekHeader } from './week-header';
import { routes,useAppNavigation } from '../navigation';
import { newTaskMemory } from '../tasks/task-editor-form';
import { restoreWeeklySelection,type WeeklySelection } from './weekly-selection-memory';
import { GuardianCompletionAction } from '../completion/guardian-completion-action';
import { GuardianBatchApproval } from '../completion/guardian-batch-approval';
import type { BatchItem } from '../completion/use-batch-approval';
import { PointsWalletPanel } from '../completion/points-wallet-panel';
export function WeeklyScope({families,profileId}:{families:readonly FamilySummary[];profileId:string}){
 const wide=useRoutineWide(),{epoch,port,routineRead,taskEditorMemory,weeklySelectionMemory}=useFamilyAccess(),navigation=useAppNavigation(),client=useQueryClient();
 const [selection,setLocalSelection]=useState<WeeklySelection>(()=>restoreWeeklySelection(weeklySelectionMemory.current,port,epoch,profileId,families));
 const rememberSelection=(next:WeeklySelection)=>{
  if(port&&next.familyId&&families.some(f=>f.id===next.familyId&&(!next.childId||f.children.some(c=>c.id===next.childId))))
   weeklySelectionMemory.current={ownerPort:port,epoch,profileId,selection:{...next,familyId:next.familyId}};
 };
 const setSelection=(next:WeeklySelection)=>{rememberSelection(next);setLocalSelection(next);};
 // Membership can be revoked without an identity epoch change while this screen is mounted.
 useEffect(()=>{
  if(selection.familyId&&!families.some(f=>f.id===selection.familyId&&(!selection.childId||f.children.some(c=>c.id===selection.childId))))setLocalSelection({});
 },[families,selection.familyId,selection.childId]);
 const family=families.find(f=>f.id===selection.familyId)??(families.length===1?families[0]:undefined);
 const selectedChildId=selection.familyId===family?.id?selection.childId:undefined;
 const child=family?.children.find(c=>c.id===selectedChildId)??(family?.children.length===1?family.children[0]:undefined);
 const selectedChildren=child?[child]:(family?.children??[]);
 // The period belongs to the family (server timezone), not to a child.
 const weekStart=family&&selection.familyId===family.id?selection.weekStart:undefined;
 const selectWeek=(next?:string)=>{if(family)setSelection({familyId:family.id,childId:child?.id,weekStart:next});};
 const queries=useQueries({queries:selectedChildren.map(c=>({
  queryKey:['routine-week',epoch,profileId,family?.id,c.id,weekStart??'current'],enabled:Boolean(family),
  queryFn:async()=>{if(!routineRead||!family)throw new Error('unavailable');const r=await routineRead.getChildWeek({familyId:family.id,childId:c.id,weekStart});if(!r.ok)throw new Error(r.error);return r.data;},
  gcTime:0,refetchInterval:weekStart===undefined?60000:false,refetchIntervalInBackground:false
 }))});
 const busy=queries.some(q=>q.isFetching),failed=queries.some(q=>q.isError);
 const data=queries.flatMap(q=>q.data?[q.data]:[]);
 const anchor=data[0];
 const hardDenied=queries.some(q=>q.isError&&q.error instanceof Error&&['forbidden','unauthorized'].includes(q.error.message));
 const mismatch=Boolean(anchor&&data.some(w=>w.localDate!==anchor.localDate||w.weekStart!==anchor.weekStart||w.weekEnd!==anchor.weekEnd||w.timezone!==anchor.timezone));
 const week:ChildWeek|undefined=!failed&&!mismatch&&anchor&&data.length===selectedChildren.length?{...anchor,occurrences:data.flatMap(w=>w.occurrences)}:undefined;
 const childNames=!child&&week?new Map(data.flatMap((w,i)=>w.occurrences.map(o=>[o.id,selectedChildren[i].displayName] as const))):undefined;
 const childByOccurrence=week?new Map(data.flatMap((w,i)=>w.occurrences.map(o=>[o.id,selectedChildren[i]] as const))):undefined;
 const renderTaskAction:WeeklyTaskActionRenderer=(task,renderCard)=>{const owner=childByOccurrence?.get(task.id);return family&&owner?<GuardianCompletionAction task={task} familyId={family.id} childId={owner.id} childName={owner.displayName} weekStart={weekStart} renderCard={renderCard}/>:renderCard();};
 const batchItems:BatchItem[]=week?week.occurrences.flatMap(task=>{
  const owner=childByOccurrence?.get(task.id);
  return owner&&task.status==='awaiting_approval'&&task.attemptId?[{task:{...task,attemptId:task.attemptId},childId:owner.id,childName:owner.displayName}]:[];
 }):[];
 const range=week?weekRange(week.weekStart,week.weekEnd):undefined;
 const refresh=()=>{queries.forEach(q=>{void q.refetch();});if(family&&child)void client.invalidateQueries({queryKey:['points-wallet',epoch,profileId,family.id,child.id]});};
 const hasChildren=selectedChildren.length>0;
 const createTask=family&&family.children.length>0?()=>{rememberSelection({familyId:family.id,childId:child?.id,weekStart});taskEditorMemory.current=newTaskMemory(epoch,profileId,family,child?.id);navigation.push(routes.tasks);}:undefined;
 const manageTasks=family?()=>{
  rememberSelection({familyId:family.id,childId:child?.id,weekStart});
  const draft=taskEditorMemory.current;
  // System/browser Back bypasses the quick editor's explicit close callback.
  // Manage opens the selected family: discard abandoned direct-create drafts
  // and drafts from a different selected family, but retain same-family edit recovery.
  if(draft&&draft.epoch===epoch&&draft.profileId===profileId&&(draft.returnToWeek||draft.familyId!==family.id))taskEditorMemory.current=undefined;
  navigation.push(routes.tasks);
 }:undefined;
 const dateControl=<RoutineBox padding={4} testID="routine-week-date-control"><RoutineRow gap={4}>
  <RoutineAction kind="plain" label="Semana anterior" display="" icon="left" disabled={!week||busy} onPress={()=>{if(week)selectWeek(addLocalDays(week.weekStart,-7));}} testID="routine-week-prev"/>
  <RoutineFlex testID="routine-week-range"><RoutineText bold center size={14}>{range?.range??'—'}</RoutineText>{range&&<RoutineText bold center size={14}>{range.year}</RoutineText>}</RoutineFlex>
  <RoutineAction kind="plain" label="Próxima semana" display="" icon="right" disabled={!week||busy} onPress={()=>{if(week)selectWeek(addLocalDays(week.weekStart,7));}} testID="routine-week-next"/>
 </RoutineRow></RoutineBox>;
 const currentAction=<RoutineAction kind="soft" label="Semana atual" disabled={busy||!hasChildren} onPress={()=>{if(weekStart)selectWeek(undefined);else refresh();}}/>;
 const navControls=wide?<RoutineRow gap={8}><RoutineFlex basis={240} grow={0}>{dateControl}</RoutineFlex>{currentAction}</RoutineRow>:<RoutineStack gap={6}>{dateControl}{currentAction}</RoutineStack>;
 // Keep selectors mounted (and focusable) while only the selected query changes.
 // A new verified identity/epoch resets this whole scope at the route entry.
 return <WeekHeader refresh={hasChildren?refresh:undefined} createTask={createTask} busy={busy} controls={hasChildren?navControls:undefined}>
  {families.length>1&&<RoutineSegment>{families.map(f=><RoutineAction key={f.id} kind="segment" flex label={f.name} selected={family?.id===f.id} onPress={()=>{if(family?.id!==f.id)setSelection({familyId:f.id});}}/>)}</RoutineSegment>}
  {family?<RoutineRow wrap gap={8} testID="routine-week-scope-actions"><RoutineFlex basis={wide?440:280}>
   {family.children.length===0?<AccessNotice kind="info">Cadastre uma criança para acompanhar a rotina.</AccessNotice>:family.children.length===1&&child?
    <RoutineText size={20} bold heading color={brand.primary} testID="routine-week-child-name">{child.displayName}</RoutineText>:
    <RoutineStack gap={6} testID="routine-week-child-selector">
     <RoutineSegment><RoutineAction kind="segment" flex label="Toda a família" selected={!child} onPress={()=>{if(child)setSelection({familyId:family.id,weekStart});}}/>{family.children.map(c=><RoutineAction key={c.id} kind="segment" flex label={c.displayName} selected={child?.id===c.id} onPress={()=>{if(child?.id!==c.id)setSelection({familyId:family.id,childId:c.id,weekStart});}}/>)}</RoutineSegment>
    </RoutineStack>}
  </RoutineFlex>{manageTasks&&<RoutineFlex basis={wide?160:280} grow={wide?0:1}><RoutineAction kind="plain" label="Gerenciar tarefas" onPress={manageTasks} testID="routine-week-manage-tasks"/></RoutineFlex>}</RoutineRow>:<RoutineText>Escolha a família.</RoutineText>}
  {family&&child&&<PointsWalletPanel familyId={family.id} childId={child.id} timezone={family.timezone}/>}
  {family&&anchor&&!hardDenied&&<GuardianBatchApproval key={epoch+':'+family.id+':'+(child?.id??'all')+':'+anchor.weekStart} items={batchItems} familyId={family.id} profileId={profileId} weekStart={anchor.weekStart}/>}
  {family&&hasChildren?<>
   {failed||mismatch?<Feedback state="error" retry={refresh}/>:week?<WeekContent key={family.id+':'+(child?.id??'all')+':'+(weekStart??'current')} week={week} childNames={childNames} childName={child?.displayName} renderTaskAction={renderTaskAction}/>:<Feedback state="loading"/>}
  </>:null}
 </WeekHeader>;
}
