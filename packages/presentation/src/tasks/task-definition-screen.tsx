'use client';
import { useState } from 'react';
import { AccessAction,BrandText,ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation } from '../navigation';
import { FamilyTaskList } from './family-task-list';
export function TaskDefinitionScreen(){
 const {state,epoch,taskEditorMemory}=useFamilyAccess();const {logo}=useAppNavigation();const [familyId,setFamilyId]=useState<string|undefined>(()=>{const m=taskEditorMemory.current;return state.status==='ready'&&state.context.kind==='guardian'&&m?.epoch===epoch&&m.profileId===state.context.profile.id?m.familyId:undefined;});
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const families=state.context.families;const family=families.length===1?families[0]:families.find(f=>f.id===familyId);
 if(!family)return <ScreenFrame logo={logo}><BrandText title>Escolha a família</BrandText>{families.map(f=><AccessAction key={f.id} onPress={()=>setFamilyId(f.id)}>{f.name}</AccessAction>)}</ScreenFrame>;
 return <FamilyTaskList key={epoch+':'+state.context.profile.id+':'+family.id} family={family} profileId={state.context.profile.id}/>;
}
