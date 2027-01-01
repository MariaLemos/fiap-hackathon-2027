'use client';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { AccessNotice,AccessAction,Feedback,brand,useRoutineWide,RoutineText,RoutineBox,RoutineStack,RoutineRow,RoutineFlex,RoutineFrame,RoutineAction } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { routes,useAppNavigation } from '../navigation';
import { routineDateLabel } from './routine-format';
import { DayContent } from './day-content';
import { Shortcuts } from './shortcuts';
import { PointsWalletPanel } from '../completion/points-wallet-panel';
import { ChildChoicesSection } from '../task-groups/child-choices-section';
export function MyDayRoutine({profileId,familyId,displayName}:{profileId:string;familyId:string;displayName:string}){
 const {routineRead,epoch,signOut,deniedChildRoute,setDeniedChildRoute}=useFamilyAccess(),nav=useAppNavigation(),wide=useRoutineWide(),client=useQueryClient();
 const query=useQuery({queryKey:['routine-day',epoch,profileId,familyId],queryFn:async()=>{
  if(!routineRead)throw new Error('unavailable');
  const r=await routineRead.getMyDay();if(!r.ok)throw new Error(r.error);return r.data;
 },gcTime:0,refetchInterval:60000,refetchIntervalInBackground:false});
 const refresh=()=>{void query.refetch();void client.invalidateQueries({queryKey:['task-groups-child',epoch,profileId,familyId],exact:true});void client.invalidateQueries({queryKey:['points-wallet',epoch,profileId,familyId,profileId]});},day=query.isError?undefined:query.data;
 return <RoutineFrame logo={nav.compactLogo??nav.logo} action={<RoutineAction label="Atualizar Meu dia" display="Atualizar" icon="refresh" disabled={query.isFetching} onPress={refresh} testID="routine-day-refresh"/>}>
  <RoutineStack gap={4}><RoutineText heading level={1} size={wide?32:28} bold color={brand.primary}>Meu dia</RoutineText><RoutineRow gap={6} wrap><RoutineText color={brand.muted}>Olá, {displayName}!</RoutineText>{day&&<RoutineText color={brand.muted}>· {routineDateLabel(day.localDate)}</RoutineText>}</RoutineRow></RoutineStack>
  <PointsWalletPanel familyId={familyId} childId={profileId} timezone={day?.timezone}/>
  {deniedChildRoute&&<><AccessNotice kind="info">Você só pode acessar seu perfil.</AccessNotice><AccessAction secondary onPress={()=>setDeniedChildRoute(false)}>Entendi</AccessAction></>}
  {query.isError?<RoutineBox><RoutineText size={18} bold heading>Seu próximo passo</RoutineText><Feedback state="error" retry={refresh}/></RoutineBox>:day?<DayContent day={day} refresh={refresh} busy={query.isFetching} showRefresh={false} shortcuts={<Shortcuts wide={wide}/>} choices={<ChildChoicesSection/>} onOpenTask={id=>nav.push(routes.task(id))}/>:<RoutineBox><RoutineText size={18} bold heading>Seu próximo passo</RoutineText><Feedback state="loading"/></RoutineBox>}
  {!day&&<Shortcuts wide={false}/>}
  <RoutineRow><RoutineFlex/><RoutineAction kind="plain" label="Sair do meu perfil" icon="exit" onPress={()=>{void signOut();}}/><RoutineFlex grow={wide?0:1}/></RoutineRow>
 </RoutineFrame>;
}
