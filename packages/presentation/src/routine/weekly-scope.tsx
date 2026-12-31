'use client';
import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { addLocalDays,type FamilySummary,type ChildWeek } from '@hackathon/core';
import { AccessNotice,Feedback,brand,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineAction,RoutineSegment } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { weekRange } from './routine-format';
import { WeekContent } from './week-content';
import { WeekHeader } from './week-header';
export function WeeklyScope({families,profileId}:{families:readonly FamilySummary[];profileId:string}){
 const wide=useRoutineWide(),{epoch,routineRead}=useFamilyAccess();
 const [selection,setSelection]=useState<{familyId?:string;childId?:string;weekStart?:string}>({});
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
 const mismatch=Boolean(anchor&&data.some(w=>w.localDate!==anchor.localDate||w.weekStart!==anchor.weekStart||w.weekEnd!==anchor.weekEnd||w.timezone!==anchor.timezone));
 const week:ChildWeek|undefined=!failed&&!mismatch&&anchor&&data.length===selectedChildren.length?{...anchor,occurrences:data.flatMap(w=>w.occurrences)}:undefined;
 const childNames=!child&&week?new Map(data.flatMap((w,i)=>w.occurrences.map(o=>[o.id,selectedChildren[i].displayName] as const))):undefined;
 const range=week?weekRange(week.weekStart,week.weekEnd):undefined;
 const refresh=()=>{queries.forEach(q=>{void q.refetch();});};
 const hasChildren=selectedChildren.length>0;
 const dateControl=<RoutineBox padding={4}><RoutineRow gap={4}>
  <RoutineAction kind="plain" label="Semana anterior" display="" icon="left" disabled={!week||busy} onPress={()=>{if(week)selectWeek(addLocalDays(week.weekStart,-7));}} testID="routine-week-prev"/>
  <RoutineFlex testID="routine-week-range"><RoutineText bold center size={14}>{range?.range??'—'}</RoutineText>{range&&<RoutineText bold center size={14}>{range.year}</RoutineText>}</RoutineFlex>
  <RoutineAction kind="plain" label="Próxima semana" display="" icon="right" disabled={!week||busy} onPress={()=>{if(week)selectWeek(addLocalDays(week.weekStart,7));}} testID="routine-week-next"/>
 </RoutineRow></RoutineBox>;
 const currentAction=<RoutineAction kind="soft" label="Semana atual" disabled={busy||!hasChildren} onPress={()=>{if(weekStart)selectWeek(undefined);else refresh();}}/>;
 const navControls=wide?<RoutineRow gap={8}><RoutineFlex basis={220}>{dateControl}</RoutineFlex>{currentAction}</RoutineRow>:<RoutineStack gap={6}>{dateControl}{currentAction}</RoutineStack>;
 // Keep selectors mounted (and focusable) while only the selected query changes.
 // A new verified identity/epoch resets this whole scope at the route entry.
 return <WeekHeader refresh={hasChildren?refresh:undefined} busy={busy} controls={hasChildren?navControls:undefined}>
  {families.length>1&&<RoutineSegment>{families.map(f=><RoutineAction key={f.id} kind="segment" flex label={f.name} selected={family?.id===f.id} onPress={()=>{if(family?.id!==f.id)setSelection({familyId:f.id});}}/>)}</RoutineSegment>}
  {family?<>
   {family.children.length===0?<AccessNotice kind="info">Cadastre uma criança para acompanhar a rotina.</AccessNotice>:family.children.length===1&&child?
    <RoutineText size={20} bold heading color={brand.primary} testID="routine-week-child-name">{child.displayName}</RoutineText>:
    <RoutineStack gap={6} testID="routine-week-child-selector">
     <RoutineSegment><RoutineAction kind="segment" flex label="Toda a família" selected={!child} onPress={()=>{if(child)setSelection({familyId:family.id,weekStart});}}/>{family.children.map(c=><RoutineAction key={c.id} kind="segment" flex label={c.displayName} selected={child?.id===c.id} onPress={()=>{if(child?.id!==c.id)setSelection({familyId:family.id,childId:c.id,weekStart});}}/>)}</RoutineSegment>
    </RoutineStack>}
  </>:<RoutineText>Escolha a família.</RoutineText>}
  {family&&hasChildren?<>
   {failed||mismatch?<Feedback state="error" retry={refresh}/>:week?<WeekContent key={family.id+':'+(child?.id??'all')+':'+(weekStart??'current')} week={week} childNames={childNames}/>:<Feedback state="loading"/>}
  </>:null}
 </WeekHeader>;
}
