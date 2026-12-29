'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addLocalDays,highlightedOccurrence,occurrencePeriod,orderedOccurrences,weeklyCounts,taskPeriods,type ChildDay,type OccurrenceSummary,type FamilySummary,type ChildWeek } from '@hackathon/core';
import { AccessAction,AccessNotice,BrandText,Feedback,AccessChoiceGrid,ScreenFrame,Surface,RoutineIcon,RoutineCount,RoutineCountGrid } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { routes,useAppNavigation } from './navigation';
const periods={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
const status={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
const icons={star:'★',book:'📚',tooth:'🪥',home:'⌂',sports:'⚽',sleep:'☾',meal:'🍽'};
const categories={routine:'Rotina',school:'Escola',wellbeing:'Bem-estar',home:'Casa',other:'Outras'};
const dateLabel=(date:string)=>date.split('-').reverse().join('/');
function TaskCard({task,today,highlight=false}:{task:OccurrenceSummary;today:string;highlight?:boolean}){
 const late=task.scheduledDate<today&&(task.status==='pending'||task.status==='returned'||task.status==='in_progress');
 return <Surface tone={highlight?'reward':'neutral'}>
  <RoutineIcon glyph={icons[task.iconKey]}/>
  <BrandText title={highlight}>{task.title}</BrandText>
  <BrandText>{categories[task.category]} · {task.scheduledTime??periods[occurrencePeriod(task)]}</BrandText>
  <BrandText>{status[task.status]}{late?' · Atrasada':''}</BrandText>
 </Surface>;
}
export function MyDayRoutine({profileId,familyId}:{profileId:string;familyId:string}){
 const {routineRead,epoch}=useFamilyAccess();
 const query=useQuery({queryKey:['routine-day',epoch,profileId,familyId],queryFn:async()=>{
  if(!routineRead)throw new Error('unavailable');
  const r=await routineRead.getMyDay();if(!r.ok)throw new Error(r.error);return r.data;
 },gcTime:0,refetchInterval:60000,refetchIntervalInBackground:false});
 if(query.isError)return <Surface><BrandText title>Seu próximo passo</BrandText><Feedback state="error" retry={()=>{void query.refetch();}}/></Surface>;
 if(!query.data)return <Surface><BrandText title>Seu próximo passo</BrandText><Feedback state="loading"/></Surface>;
 return <DayContent day={query.data} refresh={()=>{void query.refetch();}} busy={query.isFetching}/>;
}
export function DayContent({day,refresh,busy=false}:{day:ChildDay;refresh:()=>void;busy?:boolean}){
 const ordered=orderedOccurrences(day.occurrences), featured=highlightedOccurrence(ordered);
 return <>
  <BrandText>{dateLabel(day.localDate)}</BrandText>
  <Surface tone="reward"><BrandText title>Seu próximo passo</BrandText>
   {featured?<TaskCard task={featured} today={day.localDate} highlight/>:
    <BrandText>{ordered.length?'Nenhuma atividade para iniciar agora.':'Nenhuma atividade programada para hoje.'}</BrandText>}
  </Surface>
  <AccessAction secondary disabled={busy} onPress={refresh}>Atualizar Meu dia</AccessAction>
  {taskPeriods.map(period=><Surface key={period} tone="support"><BrandText title>{periods[period]}</BrandText>
   {ordered.filter(o=>occurrencePeriod(o)===period).length===0?<BrandText>Nenhuma atividade neste período.</BrandText>:
   ordered.filter(o=>occurrencePeriod(o)===period).map(o=>o.id===featured?.id?
    <BrandText key={o.id}>{o.title} · Em destaque acima</BrandText>:<TaskCard key={o.id} task={o} today={day.localDate}/>)}
  </Surface>)}
 </>;
}
export function WeekContent({week}:{week:ChildWeek}){
 const counts=weeklyCounts(week.occurrences),items=orderedOccurrences(week.occurrences);
 return <>
  <BrandText title>{dateLabel(week.weekStart)} a {dateLabel(week.weekEnd)}</BrandText>
  <RoutineCountGrid>
   <RoutineCount testID="routine-count-completed" value={counts.completed} label="Concluídas" tone="support"/>
   <RoutineCount testID="routine-count-pending" value={counts.pending} label="Pendentes"/>
   <RoutineCount testID="routine-count-awaiting" value={counts.awaiting} label="Aguardando confirmação" tone="reward"/>
  </RoutineCountGrid>
  {items.length===0?<AccessNotice kind="info">Nenhuma atividade nesta semana.</AccessNotice>:null}
  {['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'].map((label,i)=>{
   const date=addLocalDays(week.weekStart,i), tasks=items.filter(o=>o.scheduledDate===date);
   return <Surface key={date}><BrandText title>{label}, {dateLabel(date)}</BrandText>
    {tasks.length?tasks.map(o=><TaskCard key={o.id} task={o} today={week.localDate}/>):<BrandText>Nenhuma atividade.</BrandText>}
   </Surface>;
  })}
 </>;
}
function ChildWeekPanel({family,childId,profileId}:{family:FamilySummary;childId:string;profileId:string}){
 const {epoch,routineRead}=useFamilyAccess(),[weekStart,setWeekStart]=useState<string>();
 const query=useQuery({queryKey:['routine-week',epoch,profileId,family.id,childId,weekStart??'current'],queryFn:async()=>{
  if(!routineRead)throw new Error('unavailable');
  const r=await routineRead.getChildWeek({familyId:family.id,childId,weekStart});if(!r.ok)throw new Error(r.error);return r.data;
 },gcTime:0,refetchInterval:weekStart===undefined?60000:false,refetchIntervalInBackground:false});
 const week=query.isError?undefined:query.data;
 return <>
  <BrandText title>Semana de {family.children.find(c=>c.id===childId)?.displayName}</BrandText>
  <AccessChoiceGrid label="Navegação semanal"><AccessAction secondary disabled={!week||query.isFetching} onPress={()=>{if(week)setWeekStart(addLocalDays(week.weekStart,-7));}}>Semana anterior</AccessAction>
  <AccessAction secondary disabled={query.isFetching} onPress={()=>{if(weekStart)setWeekStart(undefined);else void query.refetch();}}>Semana atual</AccessAction>
  <AccessAction secondary disabled={!week||query.isFetching} onPress={()=>{if(week)setWeekStart(addLocalDays(week.weekStart,7));}}>Próxima semana</AccessAction></AccessChoiceGrid>
  <AccessAction secondary disabled={query.isFetching} onPress={()=>{void query.refetch();}}>Atualizar painel semanal</AccessAction>
  {query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:week?<WeekContent week={week}/>:<Feedback state="loading"/>}
 </>;
}
function FamilyWeek({family,profileId}:{family:FamilySummary;profileId:string}){
 const [selected,setSelected]=useState<string>();
 const child=family.children.find(c=>c.id===selected)??(family.children.length===1?family.children[0]:undefined);
 return <><BrandText>Escolha a criança para acompanhar a semana.</BrandText>
  {family.children.length===0?<AccessNotice kind="info">Cadastre uma criança para acompanhar a rotina.</AccessNotice>:family.children.map(c=>
   <AccessAction key={c.id} selected={child?.id===c.id} secondary={child?.id!==c.id} onPress={()=>setSelected(c.id)}>{c.displayName}</AccessAction>)}
  {child&&<ChildWeekPanel key={child.id} family={family} childId={child.id} profileId={profileId}/>}
 </>;
}
export function WeeklyRoutineScreen(){
 const {state,epoch}=useFamilyAccess(),nav=useAppNavigation(),[selected,setSelected]=useState<string>();
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const {families,profile}=state.context;
 const family=families.find(f=>f.id===selected)??(families.length===1?families[0]:undefined);
 return <ScreenFrame logo={nav.logo}>
  <BrandText title>Painel semanal</BrandText>
  {families.length>1&&families.map(f=><AccessAction key={f.id} selected={family?.id===f.id} secondary={family?.id!==f.id} onPress={()=>setSelected(f.id)}>{f.name}</AccessAction>)}
  {family?<FamilyWeek key={epoch+':'+profile.id+':'+family.id} family={family} profileId={profile.id}/>:<BrandText>Escolha a família.</BrandText>}
  <AccessAction secondary onPress={()=>nav.replace(routes.family)}>Voltar para família</AccessAction>
 </ScreenFrame>;
}
