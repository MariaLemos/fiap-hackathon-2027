'use client';
import { useEffect,useState } from 'react';
import { AccessAction,BrandText,ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { returnToWeeklyPanel,useAppNavigation } from '../navigation';
import { FamilyTaskList } from './family-task-list';
import { restoreWeeklySelection } from '../routine/weekly-selection-memory';
export function TaskDefinitionScreen(){
 const {state,port,epoch,taskEditorMemory,weeklySelectionMemory}=useFamilyAccess();const navigation=useAppNavigation(),{logo}=navigation;const [familyId,setFamilyId]=useState<string|undefined>(()=>{if(state.status!=='ready'||state.context.kind!=='guardian')return undefined;const m=taskEditorMemory.current;if(m?.epoch===epoch&&m.profileId===state.context.profile.id&&state.context.families.some(f=>f.id===m.familyId))return m.familyId;return restoreWeeklySelection(weeklySelectionMemory.current,port,epoch,state.context.profile.id,state.context.families).familyId;});
 useEffect(()=>{if(state.status==='ready'&&state.context.kind==='guardian'&&familyId&&!state.context.families.some(f=>f.id===familyId))setFamilyId(undefined);},[state,familyId]);
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const families=state.context.families;const family=families.length===1?families[0]:families.find(f=>f.id===familyId);
 if(!family)return <ScreenFrame logo={logo}><BrandText title>Escolha a família</BrandText>{families.map(f=><AccessAction key={f.id} onPress={()=>setFamilyId(f.id)}>{f.name}</AccessAction>)}<AccessAction secondary onPress={()=>returnToWeeklyPanel(navigation)}>Voltar ao painel semanal</AccessAction></ScreenFrame>;
 return <FamilyTaskList key={epoch+':'+state.context.profile.id+':'+family.id} family={family} profileId={state.context.profile.id}/>;
}
