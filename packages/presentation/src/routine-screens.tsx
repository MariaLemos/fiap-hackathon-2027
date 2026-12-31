'use client';
import { useState,type ReactNode } from 'react';
import { useQuery,useQueries } from '@tanstack/react-query';
import { addLocalDays,highlightedOccurrence,occurrencePeriod,orderedOccurrences,weeklyCounts,taskPeriods,type ChildDay,type OccurrenceSummary,type FamilySummary,type ChildWeek } from '@hackathon/core';
import { WeeklyDayStrip,AccessAction,AccessNotice,Feedback,brand,useRoutineWide,useRoutineCompactScale,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineFrame,RoutineAction,RoutineIconTile,RoutineStatus,RoutineHero,RoutinePeriodHeader,RoutineCountCard,RoutineCountRow,RoutineSegment,RoutineShortcutContent,RoutineColumns } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { routes,useAppNavigation } from './navigation';
const periods={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
const status={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
const categories={routine:'Rotina',school:'Escola',wellbeing:'Bem-estar',home:'Casa',other:'Outras'};
const months=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function dateParts(date:string){const [year,month,day]=date.split('-');return {year,month:months[Number(month)-1],day:Number(day)};}
export function routineDateLabel(date:string){const p=dateParts(date);return p.day+' '+p.month+' '+p.year;}
function weekRange(start:string,end:string){
 const a=dateParts(start),b=dateParts(end);
 return {range:a.day+' '+a.month+' – '+b.day+' '+b.month,year:a.year===b.year?a.year:a.year+' – '+b.year};
}
function TaskMeta({task,today,hero=false}:{task:OccurrenceSummary;today:string;hero?:boolean}){
 const late=task.scheduledDate<today&&(task.status==='pending'||task.status==='returned'||task.status==='in_progress');
 return <RoutineStack gap={4}>
  <RoutineText size={hero?20:16} bold color={hero?brand.surface:brand.ink}>{task.title}</RoutineText>
  <RoutineText size={14} color={hero?brand.surface:brand.muted}>{categories[task.category]} · {task.scheduledTime??periods[occurrencePeriod(task)]}</RoutineText>
  <RoutineStatus label={status[task.status]+(late?' · Atrasada':'')} kind={task.status} overdue={late}/>
 </RoutineStack>;
}
function taskAction(task:OccurrenceSummary){return task.status==='pending'?'Abrir atividade':task.status==='in_progress'?'Continuar atividade':'Ver atividade';}
function TaskCard({task,today,onOpen,childName}:{task:OccurrenceSummary;today:string;onOpen?:(id:string)=>void;childName?:string}){
 return <RoutineStack gap={8}><RoutineRow gap={8}><RoutineIconTile name={task.iconKey} size={34} color={brand.primary}/><RoutineFlex>{childName&&<RoutineText size={13} bold color={brand.primary}>{childName}</RoutineText>}<TaskMeta task={task} today={today}/></RoutineFlex></RoutineRow>{onOpen&&<RoutineAction kind="soft" label={taskAction(task)+' '+task.title} display={taskAction(task)} onPress={()=>onOpen(task.id)} testID={'routine-open-'+task.id}/>}</RoutineStack>;
}
function Shortcuts({wide}:{wide:boolean}){
 const {Link}=useAppNavigation();
 const compactScale=useRoutineCompactScale();
 const agenda=<Link to={routes.agenda} label="Ver agenda" tone="agenda"><RoutineShortcutContent name="calendar" label="Ver agenda" wide={wide}/></Link>;
 const rewards=<Link to={routes.rewards} label="Ver recompensas" tone="rewards"><RoutineShortcutContent name="gift" label="Ver recompensas" wide={wide}/></Link>;
 return <RoutineStack gap={8}>
  {!wide&&<RoutineText size={20} bold heading>Atalhos</RoutineText>}
  {wide||compactScale?<RoutineStack testID="routine-shortcuts">{agenda}{rewards}</RoutineStack>:
   <RoutineColumns wide testID="routine-shortcuts"><RoutineFlex basis={128}>{agenda}</RoutineFlex><RoutineFlex basis={128}>{rewards}</RoutineFlex></RoutineColumns>}
 </RoutineStack>;
}
export function MyDayRoutine({profileId,familyId,displayName}:{profileId:string;familyId:string;displayName:string}){
 const {routineRead,epoch,signOut,deniedChildRoute,setDeniedChildRoute}=useFamilyAccess(),nav=useAppNavigation(),wide=useRoutineWide();
 const query=useQuery({queryKey:['routine-day',epoch,profileId,familyId],queryFn:async()=>{
  if(!routineRead)throw new Error('unavailable');
  const r=await routineRead.getMyDay();if(!r.ok)throw new Error(r.error);return r.data;
 },gcTime:0,refetchInterval:60000,refetchIntervalInBackground:false});
 const refresh=()=>{void query.refetch();},day=query.isError?undefined:query.data;
 return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineAction label="Atualizar Meu dia" display="Atualizar" icon="refresh" disabled={query.isFetching} onPress={refresh} testID="routine-day-refresh"/>}>
  <RoutineStack gap={4}><RoutineText heading level={1} size={wide?32:28} bold color={brand.primary}>Meu dia</RoutineText><RoutineRow gap={6} wrap><RoutineText color={brand.muted}>Olá, {displayName}!</RoutineText>{day&&<RoutineText color={brand.muted}>· {routineDateLabel(day.localDate)}</RoutineText>}</RoutineRow></RoutineStack>
  {deniedChildRoute&&<><AccessNotice kind="info">Você só pode acessar seu perfil.</AccessNotice><AccessAction secondary onPress={()=>setDeniedChildRoute(false)}>Entendi</AccessAction></>}
  {query.isError?<RoutineBox><RoutineText size={18} bold heading>Seu próximo passo</RoutineText><Feedback state="error" retry={refresh}/></RoutineBox>:day?<DayContent day={day} refresh={refresh} busy={query.isFetching} showRefresh={false} shortcuts={<Shortcuts wide={wide}/>} onOpenTask={id=>nav.push(routes.task(id))}/>:<RoutineBox><RoutineText size={18} bold heading>Seu próximo passo</RoutineText><Feedback state="loading"/></RoutineBox>}
  {!day&&<Shortcuts wide={false}/>}
  <RoutineRow><RoutineFlex/><RoutineAction kind="plain" label="Sair do meu perfil" icon="exit" onPress={()=>{void signOut();}}/><RoutineFlex grow={wide?0:1}/></RoutineRow>
 </RoutineFrame>;
}
export function DayContent({day,refresh,busy=false,showRefresh=true,shortcuts,onOpenTask}:{day:ChildDay;refresh:()=>void;busy?:boolean;showRefresh?:boolean;shortcuts?:ReactNode;onOpenTask?:(id:string)=>void}){
 const wide=useRoutineWide(),ordered=orderedOccurrences(day.occurrences),featured=highlightedOccurrence(ordered);
 const hero=<RoutineHero wide={wide}>{featured?<><RoutineIconTile name={featured.iconKey} size={52} fill={brand.iconLavender}/><RoutineFlex><TaskMeta task={featured} today={day.localDate} hero/>{onOpenTask&&<RoutineAction kind="soft" label={taskAction(featured)+' '+featured.title} display={taskAction(featured)} onPress={()=>onOpenTask(featured.id)} testID="routine-open-featured"/>}</RoutineFlex></>:<RoutineFlex><RoutineText color={brand.surface}>{ordered.length?'Nenhuma atividade para iniciar agora.':'Nenhuma atividade programada para hoje.'}</RoutineText></RoutineFlex>}</RoutineHero>;
 return <>
  {showRefresh&&<RoutineAction label="Atualizar Meu dia" icon="refresh" disabled={busy} onPress={refresh} testID="routine-day-refresh"/>}
  {wide&&shortcuts?<RoutineColumns wide testID="routine-day-top"><RoutineFlex grow={2}>{hero}</RoutineFlex><RoutineFlex>{shortcuts}</RoutineFlex></RoutineColumns>:hero}
  <RoutineText size={22} bold heading>Sua rotina</RoutineText>
  <RoutineColumns wide={wide} testID="routine-periods">
   {taskPeriods.map(period=>{const card=<RoutineBox stretch={wide} testID={'routine-period-'+period}><RoutinePeriodHeader name={period} label={periods[period]}/>
     {ordered.filter(o=>occurrencePeriod(o)===period).length===0?<RoutineText size={14} color={brand.muted}>Nenhuma atividade neste período.</RoutineText>:
      ordered.filter(o=>occurrencePeriod(o)===period).map(o=>o.id===featured?.id?
       <RoutineStack key={o.id} gap={2} testID="routine-featured-reference"><RoutineText bold>{o.title}</RoutineText><RoutineText size={14} color={brand.muted}>Em destaque acima</RoutineText></RoutineStack>:<TaskCard key={o.id} task={o} today={day.localDate} onOpen={onOpenTask}/>)}
    </RoutineBox>;return wide?<RoutineFlex key={period}>{card}</RoutineFlex>:<RoutineStack key={period}>{card}</RoutineStack>;})}
  </RoutineColumns>
  {!wide&&shortcuts}
 </>;
}
type CalendarDay={label:string;date:string;tasks:OccurrenceSummary[]};
function CalendarCard({day,today,childNames}:{day:CalendarDay;today:string;childNames?:ReadonlyMap<string,string>}){
 return <RoutineBox testID={'routine-calendar-'+day.date} stretch>
  <RoutineStack gap={2}><RoutineText size={16} bold heading>{day.label}</RoutineText><RoutineText size={13} color={brand.muted}>{routineDateLabel(day.date)}</RoutineText></RoutineStack>
  {day.tasks.length?day.tasks.map(task=><TaskCard key={task.id} task={task} today={today} childName={childNames?.get(task.id)}/>):<RoutineText size={13} color={brand.muted}>Sem atividades</RoutineText>}
 </RoutineBox>;
}
/** Always keep the seven dates in chronological DOM order. */
function Calendar({week,items,childNames}:{week:ChildWeek;items:OccurrenceSummary[];childNames?:ReadonlyMap<string,string>}){
 const days=['Segunda','Terça','Quarta','Quinta','Sexta','Sábado','Domingo'].map((label,i)=>{const date=addLocalDays(week.weekStart,i);return {label,date,tasks:items.filter(o=>o.scheduledDate===date)};});
 const todayIndex=days.findIndex(day=>day.date===week.localDate);
 return <WeeklyDayStrip initialIndex={todayIndex<0?0:todayIndex} days={days.map(day=>({date:day.date,content:<CalendarCard day={day} today={week.localDate} childNames={childNames}/>}))}/>;
}
export function WeekContent({week,childNames}:{week:ChildWeek;childNames?:ReadonlyMap<string,string>}){
 const wide=useRoutineWide(),counts=weeklyCounts(week.occurrences),items=orderedOccurrences(week.occurrences);
 return <>
  <RoutineCountRow>
   <RoutineCountCard testID="routine-count-completed" value={counts.completed} label="Concluídas" tone="support" wide={wide}/>
   <RoutineCountCard testID="routine-count-pending" value={counts.pending} label="Pendentes" wide={wide}/>
   <RoutineCountCard testID="routine-count-awaiting" value={counts.awaiting} label="Aguardando confirmação" tone="waiting" wide={wide}/>
  </RoutineCountRow>
  <RoutineText size={22} bold heading>Atividades da semana</RoutineText>
  {items.length===0?<AccessNotice kind="info">Nenhuma atividade nesta semana.</AccessNotice>:null}
  <Calendar week={week} items={items} childNames={childNames}/>
 </>;
}
function WeekHeader({refresh,busy=false,controls,children}:{refresh?:()=>void;busy?:boolean;controls?:ReactNode;children:ReactNode}){
 const nav=useAppNavigation(),wide=useRoutineWide();
 return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineAction label="Atualizar painel semanal" display="Atualizar" icon="refresh" disabled={busy||!refresh} onPress={()=>refresh?.()} testID="routine-week-refresh"/>}>
  <RoutineRow wrap gap={12} testID="routine-week-header">
   <RoutineFlex basis={250}><RoutineText heading level={1} size={wide?32:28} bold color={brand.primary}>Painel semanal</RoutineText><RoutineText color={brand.muted}>Acompanhe a rotina da família</RoutineText></RoutineFlex>
   {wide&&controls&&<RoutineFlex basis={400}>{controls}</RoutineFlex>}
  </RoutineRow>
  {!wide&&controls}
  {children}
  <RoutineRow>{!wide&&<RoutineFlex/>}<RoutineAction kind="plain" label="Voltar para família" icon="left" onPress={()=>nav.replace(routes.family)}/><RoutineFlex/></RoutineRow>
 </RoutineFrame>;
}
function WeeklyScope({families,profileId}:{families:readonly FamilySummary[];profileId:string}){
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
export function WeeklyRoutineScreen(){
 const {state,epoch}=useFamilyAccess();
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const {families,profile}=state.context;
 return <WeeklyScope key={epoch+':'+profile.id} families={families} profileId={profile.id}/>;
}
