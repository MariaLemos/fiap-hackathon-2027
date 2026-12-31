'use client';
import { canonicalOccurrenceId } from '@hackathon/core';
import { Feedback,RoutineFrame,RoutineText,RoutineAction } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { GuidedTaskRoute } from './guided-task-route';
export function GuidedTaskScreen({id}:{id:unknown}){
 const {state,epoch}=useFamilyAccess(),nav=useAppNavigation();
 if(state.status!=='ready'||state.context.kind!=='child')return null;
 const occurrenceId=canonicalOccurrenceId(id);
 if(!occurrenceId)return <RoutineFrame logo={nav.compactLogo??nav.logo}><RoutineText heading level={1} size={24} bold>Detalhes da atividade</RoutineText><RoutineText>Identificador inválido.</RoutineText><Feedback state="error"/><RoutineAction kind="soft" label="Voltar para Meu dia" onPress={()=>nav.replace(routes.child)}/></RoutineFrame>;
 return <GuidedTaskRoute key={epoch+':'+state.context.profile.id+':'+state.context.family.id+':'+occurrenceId} occurrenceId={occurrenceId} profileId={state.context.profile.id} familyId={state.context.family.id}/>;
}
