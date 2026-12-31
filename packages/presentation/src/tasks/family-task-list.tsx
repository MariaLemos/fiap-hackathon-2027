'use client';
import { useState,useEffect } from 'react';
import { useQuery,useMutation,useQueryClient } from '@tanstack/react-query';
import type { TaskDefinition,FamilySummary,AccessError } from '@hackathon/core';
import { AccessAction,Button,AccessNotice,AccessChoiceGrid,BrandText,ScreenFrame,AccessPanel,Surface,Feedback } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes,returnToWeeklyPanel } from '../navigation';
import { accessErrorMessage } from '../family-access-views';
import { categoryLabels,iconLabels,recurrenceLabels } from './task-labels';
import { valuesFor,type TaskEditorMemory } from './task-editor-form';
import { TaskEditor } from './task-editor';
import { restoreWeeklySelection } from '../routine/weekly-selection-memory';
export function FamilyTaskList({family,profileId}:{family:FamilySummary;profileId:string}){
 const {taskDefinitions,port,epoch,taskEditorMemory,weeklySelectionMemory}=useFamilyAccess();const navigation=useAppNavigation(),client=useQueryClient();
 const [childId,setChildId]=useState<string>();const [editing,setEditing]=useState<TaskEditorMemory|undefined>(()=>{const m=taskEditorMemory.current;return m?.epoch===epoch&&m.profileId===profileId&&m.familyId===family.id?m:undefined;});const [archive,setArchive]=useState<TaskDefinition>();const [error,setError]=useState<AccessError>();
 const [recoveringTask,setRecoveringTask]=useState(()=>editing?.taskId??null);
 const key=['task-definitions',epoch,family.id] as const;
 const query=useQuery({queryKey:[...key,childId??'all'],queryFn:async()=>{
  if(!taskDefinitions)throw new Error('unavailable');const result=await taskDefinitions.listTaskDefinitions({familyId:family.id,childId});if(!result.ok)throw new Error(result.error);return result.data;
 },gcTime:0});
 useEffect(()=>{if(recoveringTask&&query.isFetchedAfterMount&&query.isSuccess&&!query.isFetching)setRecoveringTask(null);},[recoveringTask,query.isFetchedAfterMount,query.isSuccess,query.isFetching]);
 const archiveMutation=useMutation({mutationFn:async(taskId:string)=>taskDefinitions?taskDefinitions.archiveTaskDefinition({familyId:family.id,taskId}):({ok:false,error:'unavailable'} as const),gcTime:0});
 const refreshMutation=useMutation({mutationFn:async()=>taskDefinitions?taskDefinitions.refreshTaskOccurrences({familyId:family.id}):({ok:false,error:'unavailable'} as const),gcTime:0});
 const [refreshed,setRefreshed]=useState(false);
 const invalidate=()=>{void client.invalidateQueries({queryKey:key});void client.invalidateQueries({queryKey:['routine-week',epoch]});void client.invalidateQueries({queryKey:['routine-day',epoch]});void client.invalidateQueries({queryKey:['task-groups-guardian',epoch]});void client.invalidateQueries({queryKey:['task-group-templates',epoch]});void client.invalidateQueries({queryKey:['task-groups-child',epoch]});};
 const openEditor=(task?:TaskDefinition)=>{const m:TaskEditorMemory={epoch,profileId,familyId:family.id,taskId:task?.id??null,values:valuesFor(task,family)};taskEditorMemory.current=m;setRecoveringTask(null);setEditing(m);};
 const closeEditor=(m:TaskEditorMemory)=>{const owned=taskEditorMemory.current===m;if(owned)taskEditorMemory.current=undefined;setRecoveringTask(null);setEditing(old=>old===m?undefined:old);if(owned&&m.returnToWeek){const knownOrigin=restoreWeeklySelection(weeklySelectionMemory.current,port,epoch,profileId,[family]).familyId===family.id;returnToWeeklyPanel(navigation,knownOrigin);}};
 if(editing!==undefined){
  // A recovered edit must re-read its target under the current authorized scope.
  const task=editing.taskId===null?undefined:query.data?.find(t=>t.id===editing.taskId);
  if(editing.taskId===null||task&&!recoveringTask)return <TaskEditor key={editing.taskId??'new'} family={family} task={task} memory={editing} onSaved={()=>{invalidate();closeEditor(editing);}} onCancel={()=>closeEditor(editing)}/>;
  return <ScreenFrame logo={navigation.logo}><AccessPanel wide>
   {query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:query.isPending||recoveringTask?<Feedback state="loading"/>:<AccessNotice kind="error">A tarefa não está mais disponível.</AccessNotice>}
   <AccessAction secondary onPress={()=>closeEditor(editing)}>Cancelar</AccessAction>
  </AccessPanel></ScreenFrame>;
 }
 const busy=archiveMutation.isPending||refreshMutation.isPending;
 return <ScreenFrame logo={navigation.logo}><AccessPanel wide>
 <BrandText title>Tarefas de {family.name}</BrandText>
 <Surface><BrandText title level={2} size={18}>Filtrar por criança</BrandText><AccessChoiceGrid label="Filtrar por criança"><AccessAction selected={childId===undefined} secondary={childId!==undefined} onPress={()=>setChildId(undefined)}>Todas as crianças</AccessAction>
 {family.children.map(c=><AccessAction key={c.id} selected={childId===c.id} secondary={childId!==c.id} onPress={()=>setChildId(c.id)}>{c.displayName}</AccessAction>)}</AccessChoiceGrid></Surface>
 <AccessAction disabled={busy||!family.children.length} onPress={()=>openEditor()}>Nova tarefa</AccessAction>
 <AccessAction secondary onPress={()=>navigation.push(routes.groups)}>Escolhas e grupos</AccessAction>
 {!family.children.length&&<AccessNotice kind="info">Cadastre uma criança antes de criar tarefas.</AccessNotice>}
 {query.isPending?<Feedback state="loading"/>:query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:query.data?.length===0?(childId?<AccessNotice kind="info">Nenhuma tarefa para {family.children.find(c=>c.id===childId)?.displayName??'esta criança'}.</AccessNotice>:<Feedback state="empty"/>):query.data?.map(task=><Surface key={task.id} tone="support">
 <BrandText title level={2} size={20}>{iconLabels[task.iconKey]} {task.title}</BrandText><BrandText>{categoryLabels[task.category]} · {recurrenceLabels[task.recurrence]} · {task.points} pontos</BrandText>
 <BrandText>{task.childIds.map(id=>family.children.find(c=>c.id===id)?.displayName??'Perfil indisponível').join(', ')}</BrandText>
 <AccessChoiceGrid label="Ações da tarefa"><Button variant="secondary" label={`Editar ${task.title}`} testID="task-definition-edit" disabled={busy} onPress={()=>openEditor(task)}>Editar</Button>
 <Button variant="secondary" label={`Arquivar ${task.title}`} testID="task-definition-archive" disabled={busy} onPress={()=>setArchive(task)}>Arquivar</Button></AccessChoiceGrid></Surface>)}
 {archive&&<Surface tone="attention"><BrandText title level={2} size={20}>Arquivar {archive.title}?</BrandText><BrandText>As oportunidades futuras ainda não iniciadas serão canceladas. O histórico será preservado.</BrandText>
 <AccessAction disabled={busy} onPress={async()=>{setError(undefined);try{const result=await archiveMutation.mutateAsync(archive.id);if(result.ok){setArchive(undefined);invalidate();}else setError(result.error);}catch{setError('unavailable');}}}>Confirmar arquivamento</AccessAction><AccessAction secondary disabled={busy} onPress={()=>setArchive(undefined)}>Manter tarefa</AccessAction></Surface>}
 <AccessAction secondary disabled={busy} onPress={async()=>{setRefreshed(false);setError(undefined);try{const result=await refreshMutation.mutateAsync();if(result.ok){setRefreshed(true);invalidate();}else setError(result.error);}catch{setError('unavailable');}}}>Atualizar programação</AccessAction>
 {refreshed&&<AccessNotice kind="success">Programação atualizada pelo servidor.</AccessNotice>}
 {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
 <AccessAction secondary onPress={()=>returnToWeeklyPanel(navigation)}>Voltar ao painel semanal</AccessAction>
 </AccessPanel></ScreenFrame>;
}
