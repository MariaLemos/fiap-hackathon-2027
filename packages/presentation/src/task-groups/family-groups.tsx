'use client';
import { useEffect,useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { AccessError,FamilySummary,TaskGroupDefinition,TaskGroupTemplate } from '@hackathon/core';
import { AccessNotice,Feedback,RoutineAction,RoutineBox,RoutineColumns,RoutineFlex,RoutineIconTile,RoutineRow,RoutineStack,RoutineText,brand,useRoutineWide } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { accessErrorMessage } from '../access-views/access-error-message';
import { GroupEditor } from './group-editor';
import { GroupTemplateEditor } from './group-template-editor';
import { groupModeLabels,groupPeriodLabels,groupRecurrenceLabels,groupValues,templateValues,copyGroupValues,copyTemplateValues,type GroupEditorMemory } from './editor-form';
class GroupReadFailure extends Error{constructor(readonly code:AccessError){super(code);}}
const hardFailure=(error:unknown)=>error instanceof GroupReadFailure&&error.code!=='unavailable';
export function FamilyGroups({family,profileId}:{family:FamilySummary;profileId:string}){
 const {taskGroups,epoch,groupEditorMemory}=useFamilyAccess(),client=useQueryClient(),wide=useRoutineWide();
 const [editing,setEditing]=useState<GroupEditorMemory|undefined>(()=>{const draft=groupEditorMemory.current;return draft?.epoch===epoch&&draft.ownerPort===taskGroups&&draft.profileId===profileId&&draft.familyId===family.id?draft:undefined;});
 const [recovering,setRecovering]=useState(Boolean(editing)),[removed,setRemoved]=useState(false);
 const [archive,setArchive]=useState<TaskGroupDefinition>(),[error,setError]=useState<AccessError>(),[busy,setBusy]=useState(false);const lock=useRef(false);
 const groupKey=['task-groups-guardian',epoch,profileId,family.id] as const,templateKey=['task-group-templates',epoch,profileId,family.id] as const;
 const currentDraft=()=>{const draft=groupEditorMemory.current;return draft&&draft.ownerPort===taskGroups&&draft.epoch===epoch&&draft.profileId===profileId&&draft.familyId===family.id?draft:undefined;};
 const discardCurrentDraft=()=>{if(currentDraft())groupEditorMemory.current=undefined;};
 const readFailure=(code:AccessError):never=>{
  // A scoped RPC denial is authoritative even before the next access-context check.
  if(code!=='unavailable'){discardCurrentDraft();setArchive(undefined);}
  throw new GroupReadFailure(code);
 };
 const groups=useQuery({queryKey:groupKey,queryFn:async({signal})=>{
  if(!taskGroups)throw new GroupReadFailure('unavailable');
  const result=await taskGroups.listTaskGroups({familyId:family.id});
  if(signal.aborted)throw new GroupReadFailure('unavailable');
  if(!result.ok)return readFailure(result.error);
  const draft=currentDraft();
  if(draft?.kind==='group'&&draft.itemId!==null&&!result.data.some(g=>g.id===draft.itemId)){discardCurrentDraft();setRemoved(true);}
  return result.data;
 },gcTime:0});
 const models=useQuery({queryKey:templateKey,queryFn:async({signal})=>{
  if(!taskGroups)throw new GroupReadFailure('unavailable');
  const result=await taskGroups.listGroupTaskTemplates({familyId:family.id});
  if(signal.aborted)throw new GroupReadFailure('unavailable');
  if(!result.ok)return readFailure(result.error);
  const draft=currentDraft();
  if(draft?.kind==='template'&&draft.itemId!==null&&!result.data.some(t=>t.id===draft.itemId&&t.groupOnly)){discardCurrentDraft();setRemoved(true);}
  return result.data;
 },gcTime:0});
 const invalidate=()=>{void client.invalidateQueries({queryKey:groupKey});void client.invalidateQueries({queryKey:templateKey});void client.invalidateQueries({queryKey:['routine-week',epoch]});void client.invalidateQueries({queryKey:['routine-day',epoch]});void client.invalidateQueries({queryKey:['task-groups-child',epoch]});};
 const closeEditor=()=>{if(groupEditorMemory.current===editing)groupEditorMemory.current=undefined;setRecovering(false);setRemoved(false);setEditing(undefined);};
 const onSaved=()=>{closeEditor();setError(undefined);invalidate();};
 const openGroup=(item?:TaskGroupDefinition)=>{if(!taskGroups)return;const draft:GroupEditorMemory={kind:'group',ownerPort:taskGroups,epoch,profileId,familyId:family.id,itemId:item?.id??null,values:copyGroupValues(groupValues(family,item))};groupEditorMemory.current=draft;setRecovering(false);setRemoved(false);setEditing(draft);};
 const openTemplate=(item?:TaskGroupTemplate)=>{if(!taskGroups)return;const draft:GroupEditorMemory={kind:'template',ownerPort:taskGroups,epoch,profileId,familyId:family.id,itemId:item?.id??null,values:copyTemplateValues(templateValues(item))};groupEditorMemory.current=draft;setRecovering(false);setRemoved(false);setEditing(draft);};
 const needsModels=editing?.kind==='group'||Boolean(editing?.kind==='template'&&editing.itemId);
 const needsGroups=Boolean(editing?.kind==='group'&&editing.itemId);
 const modelsFresh=!needsModels||models.isFetchedAfterMount&&models.isSuccess&&!models.isFetching;
 const groupsFresh=!needsGroups||groups.isFetchedAfterMount&&groups.isSuccess&&!groups.isFetching;
 const draftMatches=Boolean(editing&&groupEditorMemory.current===editing&&editing.ownerPort===taskGroups&&editing.epoch===epoch&&editing.profileId===profileId&&editing.familyId===family.id);
 useEffect(()=>{if(recovering&&modelsFresh&&groupsFresh)setRecovering(false);},[recovering,modelsFresh,groupsFresh]);
 useEffect(()=>{if(editing&&!draftMatches){if(groupEditorMemory.current===editing)groupEditorMemory.current=undefined;setEditing(undefined);setRecovering(false);}},[editing,draftMatches,groupEditorMemory]);
 const archiveGroup=async()=>{if(!archive||!taskGroups||lock.current)return;lock.current=true;setBusy(true);setError(undefined);try{const result=await taskGroups.archiveTaskGroup({familyId:family.id,groupId:archive.id});if(result.ok){setArchive(undefined);invalidate();}else setError(result.error);}catch{setError('unavailable');}finally{lock.current=false;setBusy(false);}};
 if(hardFailure(groups.error)||hardFailure(models.error))return <RoutineBox>
  <Feedback state="error" retry={()=>{void groups.refetch();void models.refetch();}}/>
 </RoutineBox>;
 if(removed)return <RoutineBox><AccessNotice kind="error">O grupo ou modelo não está mais disponível.</AccessNotice><RoutineAction label="Cancelar" onPress={closeEditor}/></RoutineBox>;
 if(editing&&!draftMatches)return null;
 if(editing&&taskGroups){
  // The provider only retains raw draft values during transient unavailable access.
  // Remounting an existing edit requires fresh scoped target/catalog reads.
  const group=editing.kind==='group'&&editing.itemId!==null?groups.data?.find(g=>g.id===editing.itemId):undefined;
  const template=editing.kind==='template'&&editing.itemId!==null?models.data?.find(t=>t.id===editing.itemId&&t.groupOnly):undefined;
  if(!recovering&&editing.kind==='group'&&models.data!==undefined&&(editing.itemId===null||group))return <>
   {models.isError&&<Feedback state="error" retry={()=>{void models.refetch();}}/>}
   <GroupEditor key={editing.itemId??'new'} family={family} templates={models.data} group={group} memory={editing}
    execute={draft=>taskGroups.saveTaskGroup({familyId:family.id,groupId:editing.itemId,draft})} onSaved={onSaved} onCancel={closeEditor}/></>;
  if(!recovering&&editing.kind==='template'&&(editing.itemId===null||template))return <GroupTemplateEditor key={editing.itemId??'new'} template={template} memory={editing}
   execute={draft=>taskGroups.saveGroupTaskTemplate({familyId:family.id,taskId:editing.itemId,draft})} onSaved={onSaved} onCancel={closeEditor}/>;
  return <RoutineBox>
   {(needsModels&&models.isError||needsGroups&&groups.isError)?<Feedback state="error" retry={()=>{if(needsModels)void models.refetch();if(needsGroups)void groups.refetch();}}/>:
    recovering||needsModels&&models.isPending||needsGroups&&groups.isPending?<Feedback state="loading"/>:
     <AccessNotice kind="error">O grupo ou modelo não está mais disponível.</AccessNotice>}
   <RoutineAction label="Cancelar" onPress={closeEditor}/>
  </RoutineBox>;
 }
 const catalog=<RoutineBox padding={16}>
  <RoutineText heading bold size={20}>Atividades disponíveis</RoutineText>
  <RoutineText size={14} color={brand.muted}>Use tarefas existentes ou crie modelos sem horário próprio.</RoutineText>
  <RoutineAction kind="soft" label="Novo modelo de atividade" disabled={busy} onPress={()=>openTemplate()}/>
  {models.isError?<Feedback state="error" retry={()=>{void models.refetch();}}/>:models.isPending?<Feedback state="loading"/>:!models.data.length?<RoutineText size={14}>Nenhuma atividade cadastrada.</RoutineText>:
   models.data.map(template=><RoutineBox key={template.id} fill={brand.lavender} outlined={false}>
    <RoutineRow gap={8}><RoutineIconTile name={template.iconKey} fill={brand.surface}/><RoutineFlex>
     <RoutineText bold>{template.title}</RoutineText><RoutineText size={13} color={brand.muted}>{template.groupOnly?'Modelo de grupo':'Tarefa individual'}</RoutineText>
    </RoutineFlex></RoutineRow>
    {template.groupOnly&&<RoutineAction kind="outline" label={'Editar modelo '+template.title} display="Editar modelo" disabled={busy} onPress={()=>openTemplate(template)}/>}
   </RoutineBox>)}
 </RoutineBox>;
 const list=<RoutineBox padding={16}>
  <RoutineText heading bold size={20}>Grupos de escolhas</RoutineText>
  <RoutineAction kind="primary" label="Novo grupo de escolhas" disabled={busy||!models.isSuccess||models.data.length<2||!family.children.length} onPress={()=>openGroup()}/>
  {models.isSuccess&&models.data.length<2&&<RoutineText size={14} color={brand.muted}>Cadastre ao menos duas atividades para criar um grupo (três para escolha de uma opção).</RoutineText>}
  {!family.children.length&&<RoutineText size={14} color={brand.muted}>Cadastre uma criança antes de criar um grupo.</RoutineText>}
  {groups.isError?<Feedback state="error" retry={()=>{void groups.refetch();}}/>:groups.isPending?<Feedback state="loading"/>:!groups.data.length?<RoutineText size={14}>Nenhum grupo cadastrado.</RoutineText>:
   groups.data.map(group=><RoutineBox key={group.id} fill={brand.lavender} outlined={false}>
    <RoutineText bold size={18}>{group.title}</RoutineText>
    <RoutineText size={14}>{groupModeLabels[group.mode]} · {groupRecurrenceLabels[group.recurrence]} · {group.scheduledTime??(group.dayPeriod?groupPeriodLabels[group.dayPeriod]:'')}</RoutineText>
    <RoutineText size={14} color={brand.muted}>{group.childIds.map(id=>family.children.find(c=>c.id===id)?.displayName??'Perfil indisponível').join(', ')}</RoutineText>
    {models.isSuccess&&group.itemTaskIds.map(id=><RoutineText key={id} size={14}>{models.data.find(t=>t.id===id)?.title??'Atividade indisponível'}</RoutineText>)}
    <RoutineRow wrap><RoutineAction kind="outline" flex label={'Editar grupo '+group.title} display="Editar" disabled={busy||!models.isSuccess} onPress={()=>openGroup(group)}/>
     <RoutineAction kind="plain" flex label={'Arquivar grupo '+group.title} display="Arquivar" disabled={busy} onPress={()=>setArchive(group)}/></RoutineRow>
   </RoutineBox>)}
  {archive&&<RoutineBox fill={brand.lavender}><RoutineText bold>Arquivar {archive.title}?</RoutineText><RoutineText size={14}>As sessões de hoje em diante ainda não iniciadas serão canceladas. Se já houver alguma atividade iniciada ou concluída, a sessão inteira será mantida, inclusive as pendentes. O histórico permanece.</RoutineText>
   <RoutineAction kind="primary" label="Confirmar arquivamento do grupo" disabled={busy} onPress={()=>{void archiveGroup();}}/>
   <RoutineAction label="Manter grupo" disabled={busy} onPress={()=>setArchive(undefined)}/>
  </RoutineBox>}
  {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
 </RoutineBox>;
 return wide?<RoutineColumns wide><RoutineFlex grow={2}>{list}</RoutineFlex><RoutineFlex>{catalog}</RoutineFlex></RoutineColumns>:<RoutineStack>{list}{catalog}</RoutineStack>;
}
