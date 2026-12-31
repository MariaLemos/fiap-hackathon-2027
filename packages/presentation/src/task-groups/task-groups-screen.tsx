'use client';
import { useState } from 'react';
import { Feedback,RoutineAction,RoutineFrame,RoutineSegment,RoutineText } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { routes,useAppNavigation } from '../navigation';
import { OverlapPreference } from './overlap-preference';
import { FamilyGroups } from './family-groups';
export function TaskGroupsScreen(){
 const {state,epoch,taskGroups,groupEditorMemory}=useFamilyAccess(),navigation=useAppNavigation(),[familyId,setFamilyId]=useState<string|undefined>(()=>{const draft=groupEditorMemory.current;return state.status==='ready'&&state.context.kind==='guardian'&&draft?.epoch===epoch&&draft.ownerPort===taskGroups&&draft.profileId===state.context.profile.id&&state.context.families.some(f=>f.id===draft.familyId)?draft.familyId:undefined;});
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const {profile,families}=state.context,family=families.length===1?families[0]:families.find(f=>f.id===familyId);
 return <RoutineFrame logo={navigation.compactLogo??navigation.logo}>
  <RoutineText heading bold size={28}>Escolhas e atividades flexíveis</RoutineText>
  {!taskGroups?<Feedback state="error"/>:<>
   <OverlapPreference key={epoch+':'+profile.id} profileId={profile.id}/>
   {families.length>1&&<RoutineSegment>{families.map(f=><RoutineAction key={f.id} flex kind="segment" selected={family?.id===f.id} label={f.name} onPress={()=>{if(family?.id!==f.id)groupEditorMemory.current=undefined;setFamilyId(f.id);}}/>)}</RoutineSegment>}
   {family?<FamilyGroups key={epoch+':'+profile.id+':'+family.id} family={family} profileId={profile.id}/>:<RoutineText>Escolha uma família.</RoutineText>}
  </>}
  <RoutineAction kind="plain" label="Voltar para tarefas" icon="left" onPress={()=>{groupEditorMemory.current=undefined;navigation.replace(routes.tasks);}}/>
 </RoutineFrame>;
}
