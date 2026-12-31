'use client';
import { useQueries } from '@tanstack/react-query';
import { occurrencePeriod, taskPeriods, type ChildWeek, type OccurrenceSummary } from '@hackathon/core';
import { AccessNotice, RoutineAction, RoutineFlex, RoutineIconTile, RoutineRow, RoutineStack, RoutineText, brand, routineTone } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';

const periodLabels={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
type ChildRead={childName:string;week?:ChildWeek;loading:boolean;error:boolean};
type PreviewItem={childName:string;task:OccurrenceSummary};
const priority=(task:OccurrenceSummary)=>task.status==='in_progress'?0:1;

/** The server's family-local date is authoritative. Never merge snapshots that
 * straddle midnight or interpret missing/failed reads as an empty routine. */
function summarize(reads:readonly ChildRead[]){
 const dates=reads.flatMap(r=>r.week?[r.week.localDate]:[]).sort();
 const localDate=dates[dates.length-1];
 const mismatched=dates.some(date=>date!==localDate);
 const loading=reads.some(r=>r.loading);
 const error=reads.some(r=>r.error)||mismatched;
 const items:PreviewItem[]=reads.flatMap(({childName,week})=>
  !week||week.localDate!==localDate?[]:week.occurrences
   .filter(task=>task.scheduledDate===localDate&&['pending','in_progress','returned'].includes(task.status))
   .map(task=>({childName,task})));
 items.sort((a,b)=>priority(a.task)-priority(b.task)||
  taskPeriods.indexOf(occurrencePeriod(a.task))-taskPeriods.indexOf(occurrencePeriod(b.task))||
  (a.task.scheduledTime??'99:99').localeCompare(b.task.scheduledTime??'99:99')||
  a.task.id.localeCompare(b.task.id));
 return {items,loading,error};
}
export function FamilyTodayPreview({familyId}:{familyId:string}){
 const {state,epoch,routineRead,active}=useFamilyAccess();
 const guardian=active&&state.status==='ready'&&state.context.kind==='guardian'?state.context:undefined;
 const family=guardian?.families.find(f=>f.id===familyId);
 const children=family?.children??[];
 const queries=useQueries({queries:children.map(child=>({
  queryKey:['routine-week',epoch,guardian?.profile.id,familyId,child.id,'current'],
  queryFn:async()=>{
   if(!routineRead)throw new Error('unavailable');
   const result=await routineRead.getChildWeek({familyId,childId:child.id,weekStart:undefined});
   if(!result.ok)throw new Error(result.error);
   return result.data;
  },gcTime:0,refetchInterval:60000,refetchIntervalInBackground:false,
 }))});
 if(!family)return null;
 const reads:ChildRead[]=children.map((child,index)=>({
  childName:child.displayName,week:queries[index].isError?undefined:queries[index].data,
  loading:queries[index].isPending,error:queries[index].isError,
 }));
 const {items,loading,error}=summarize(reads);
 const retry=()=>{for(const query of queries)void query.refetch();};
 return <RoutineStack gap={12} testID="family-today-preview">
  <RoutineRow gap={8}><RoutineIconTile name="calendar" size={36} fill={brand.iconLavender} color={brand.primary}/><RoutineFlex><RoutineText heading bold size={20} color={brand.primary}>Hoje em família</RoutineText></RoutineFlex></RoutineRow>
  {children.length===0?<RoutineText size={14} color={brand.muted}>Cadastre uma criança para acompanhar a rotina de hoje.</RoutineText>:<>
   {items.slice(0,3).map(({childName,task})=><RoutineStack key={task.id} gap={4}>
    <RoutineRow gap={10}>
     <RoutineIconTile name={task.iconKey} fill={task.status==='in_progress'?routineTone.honey:routineTone.lavender} color={brand.primary} size={36}/>
     <RoutineFlex>
      <RoutineText bold size={15}>{task.title}</RoutineText>
      <RoutineText size={13} color={brand.muted}>{childName} · {task.scheduledTime??periodLabels[occurrencePeriod(task)]}</RoutineText>
      {task.status==='in_progress'&&<RoutineText size={12} bold color={brand.primary}>Em andamento</RoutineText>}
      {task.status==='returned'&&<RoutineText size={12} bold color={brand.primary}>Nova tentativa</RoutineText>}
     </RoutineFlex>
    </RoutineRow>
   </RoutineStack>)}
   {items.length>3&&<RoutineText size={13} color={brand.muted}>Mais {items.length-3} {items.length===4?'atividade pendente':'atividades pendentes'}{error||loading?' nos perfis consultados':''}.</RoutineText>}
   {loading&&<AccessNotice kind="info">Buscando atividades de hoje…</AccessNotice>}
   {error&&<>
    <AccessNotice kind="error">Não foi possível consultar toda a rotina de hoje.{items.length>0?' Confira os perfis já consultados.':''}</AccessNotice>
    <RoutineAction kind="outline" label="Atualizar rotina de hoje" icon="refresh" disabled={queries.some(query=>query.isFetching)} onPress={retry}/>
   </>}
   {!loading&&!error&&items.length===0&&<RoutineText size={14} color={brand.muted}>Nenhuma atividade pendente para hoje.</RoutineText>}
  </>}
 </RoutineStack>;
}
