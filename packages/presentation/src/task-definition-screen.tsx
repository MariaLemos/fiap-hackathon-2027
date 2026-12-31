'use client';
import { useState, useRef, useEffect } from 'react';
import { useForm, useController, useFieldArray, type Control, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { taskCategories,taskIcons,taskRecurrences,taskPeriods,taskConfirmations,validLocalDate,validTaskDraft,
 type TaskDraft,type TaskDefinition,type FamilySummary,type AccessError } from '@hackathon/core';
import { AccessAction,AccessField,AccessNotice,AccessChoiceGrid,BrandText,ScreenFrame,AccessPanel,Surface,Feedback } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { useAppNavigation,routes } from './navigation';
import { accessErrorMessage } from './family-access-views';

const categoryLabels={routine:'Rotina',school:'Escola',wellbeing:'Bem-estar',home:'Casa',other:'Outras'};
const iconLabels={star:'★ Estrela',book:'📚 Livros',tooth:'🪥 Higiene',home:'⌂ Casa',sports:'⚽ Esportes',sleep:'☾ Descanso',meal:'🍽 Refeição'};
const recurrenceLabels={once:'Uma vez',daily:'Todos os dias',weekly:'Dias da semana'};
const periodLabels={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
const confirmationLabels={self:'Autoconfirmação',guardian:'Confirmação do responsável'};
const weekdayLabels=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const optionalInteger=z.string().refine(v=>v===''||/^\d+$/.test(v)&&Number(v)>0&&Number(v)<=2147483647,'Use minutos inteiros positivos ou deixe vazio.');
const schema=z.object({
 title:z.string().trim().min(1,'Informe o título.').refine(v=>[...v].length<=120,'Use até 120 caracteres.'),
 description:z.string().trim().refine(v=>[...v].length<=1000,'Use até 1000 caracteres.'),category:z.enum(taskCategories),iconKey:z.enum(taskIcons),
 durationMinutes:optionalInteger,points:z.string().refine(v=>/^\d+$/.test(v)&&Number(v)<=2147483647,'Informe pontos inteiros, zero ou mais.'),
 confirmationMode:z.enum(taskConfirmations),recurrence:z.enum(taskRecurrences),
 startsOn:z.string().refine(validLocalDate,'Informe uma data válida AAAA-MM-DD.'),
 endsOn:z.string(),
 weekdays:z.array(z.number().int().min(1).max(7)),
 schedule:z.enum(['period','time']),scheduledTime:z.string(),dayPeriod:z.enum(taskPeriods),
 childIds:z.array(z.string()).min(1,'Selecione ao menos uma criança.'),
 steps:z.array(z.object({instruction:z.string().trim().min(1,'Informe a instrução.').refine(v=>[...v].length<=500,'Use até 500 caracteres.'),durationMinutes:optionalInteger})).max(50),
}).superRefine((v,ctx)=>{
 if(v.recurrence==='weekly'&&v.weekdays.length===0)ctx.addIssue({code:'custom',path:['weekdays'],message:'Selecione os dias da semana.'});
 if(v.recurrence!=='once'&&v.endsOn){
  if(!validLocalDate(v.endsOn))ctx.addIssue({code:'custom',path:['endsOn'],message:'Informe uma data válida AAAA-MM-DD.'});
  else if(v.endsOn<v.startsOn)ctx.addIssue({code:'custom',path:['endsOn'],message:'A data final não pode ser anterior à inicial.'});
 }
 if(v.schedule==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.scheduledTime))ctx.addIssue({code:'custom',path:['scheduledTime'],message:'Use o horário HH:MM.'});
});
type FormValues=z.infer<typeof schema>;
/** One ephemeral unsaved editor, scoped to independently verified identity + family. */
export type TaskEditorMemory={epoch:number;profileId:string;familyId:string;taskId:string|null;values:FormValues};
function copyValues(v:FormValues):FormValues {return {...v,weekdays:[...v.weekdays],childIds:[...v.childIds],steps:v.steps.map(s=>({...s}))};}
function todayInFamily(timezone:string) {
 // PostgreSQL accepts timezone names independently of the device ICU database.
 // Never substitute the device's own date if this family timezone cannot be formatted.
 try{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get=(key:string)=>parts.find(p=>p.type===key)?.value??'';
  const date=get('year')+'-'+get('month')+'-'+get('day');
  return validLocalDate(date)?date:'';
 }catch{return '';}
}
function valuesFor(task:TaskDefinition|undefined,family:FamilySummary):FormValues {
 return {title:task?.title??'',description:task?.description??'',category:task?.category??'routine',iconKey:task?.iconKey??'star',
 durationMinutes:task?.durationMinutes?.toString()??'',points:task?.points?.toString()??'0',confirmationMode:task?.confirmationMode??'guardian',
 recurrence:task?.recurrence??'once',startsOn:task?.startsOn??todayInFamily(family.timezone),endsOn:task?.endsOn??'',weekdays:task?.weekdays??[],
 schedule:task?.scheduledTime?'time':'period',scheduledTime:task?.scheduledTime??'',dayPeriod:task?.dayPeriod??'morning',
 childIds:task?.childIds??[],steps:(task?.steps??[]).map(s=>({instruction:s.instruction,durationMinutes:s.durationMinutes?.toString()??''}))};
}
function toDraft(v:FormValues):TaskDraft {
 return {title:v.title.trim(),description:v.description.trim()||null,category:v.category,iconKey:v.iconKey,
 durationMinutes:v.durationMinutes?Number(v.durationMinutes):null,points:Number(v.points),confirmationMode:v.confirmationMode,
 recurrence:v.recurrence,startsOn:v.startsOn,endsOn:v.recurrence==='once'?null:v.endsOn||null,
 weekdays:v.recurrence==='weekly'?[...v.weekdays].sort((a,b)=>a-b):null,
 scheduledTime:v.schedule==='time'?v.scheduledTime:null,dayPeriod:v.schedule==='period'?v.dayPeriod:null,
 childIds:v.childIds,steps:v.steps.map(s=>({instruction:s.instruction.trim(),durationMinutes:s.durationMinutes?Number(s.durationMinutes):null}))};
}
function TextField({control,name,label,pending,hint}:{control:Control<FormValues>;name:FieldPath<FormValues>;label:string;pending:boolean;hint?:string}) {
 const {field,fieldState}=useController({control,name});
 const numeric=name==='durationMinutes'||name==='points'||name.endsWith('.durationMinutes');
 const required=['title','points','startsOn','scheduledTime'].includes(name)||name.endsWith('.instruction');
 return <AccessField label={label} testID={'task-'+name.replaceAll('.','-')} kind={numeric?'numeric':'text'} required={required} hint={hint} disabled={pending} field={{value:String(field.value??''),onChange:field.onChange,onBlur:field.onBlur,inputRef:field.ref,error:fieldState.error?.message}}/>;
}
function Choice<T extends string>({label,values,selected,onChange,pending,labels,compact=false}:{label:string;values:readonly T[];selected:T;onChange:(v:T)=>void;pending:boolean;labels:Record<T,string>;compact?:boolean}) {
 return <Surface><BrandText title level={2} size={18}>{label}</BrandText><AccessChoiceGrid label={label} compact={compact}>{values.map(value=><AccessAction key={value} selected={value===selected} secondary={value!==selected}
 disabled={pending} onPress={()=>onChange(value)}>{value===selected?'Selecionado: ':''}{labels[value]}</AccessAction>)}</AccessChoiceGrid></Surface>;
}
function TaskEditor({family,task,memory,onSaved,onCancel}:{family:FamilySummary;task?:TaskDefinition;memory:TaskEditorMemory;onSaved:()=>void;onCancel:()=>void}) {
 const {taskDefinitions}=useFamilyAccess(); const {logo}=useAppNavigation();
 const form=useForm<FormValues>({resolver:zodResolver(schema),defaultValues:copyValues(memory.values),mode:'onTouched'});
 // Capture each edit before a transient authorization failure can unmount the screen.
 // Mutate only this slot; retired sessions cannot repopulate the provider ref.
 useEffect(()=>{const sub=form.watch(()=>{memory.values=copyValues(form.getValues());});return ()=>sub.unsubscribe();},[form.watch,form.getValues,memory]);
 const steps=useFieldArray({control:form.control,name:'steps'});
 const [error,setError]=useState<AccessError>();const busy=useRef(false);
 const [submitAtTop,setSubmitAtTop]=useState(false),[invalid,setInvalid]=useState(false);
 const firstChild=useRef<{focus?:()=>void}|null>(null),firstDay=useRef<{focus?:()=>void}|null>(null);
 const rememberFocus=(target:typeof firstChild)=>(instance:unknown)=>{target.current=instance as typeof target.current;};
 const mutation=useMutation({mutationFn:async(draft:TaskDraft)=>taskDefinitions?taskDefinitions.saveTaskDefinition({familyId:family.id,taskId:task?.id??null,draft}):({ok:false,error:'unavailable'} as const),gcTime:0});
 const pending=mutation.isPending;
 const v=form.watch();
 const submit=form.handleSubmit(async values=>{
   if(busy.current)return; const draft=toDraft(values);
   if(!validTaskDraft(draft)){setError('validation_error');return;}
   busy.current=true;setError(undefined);setInvalid(false);
   try{const result=await mutation.mutateAsync(draft);if(result.ok){mutation.reset();onSaved();}else setError(result.error);}
   catch{setError('unavailable');}finally{busy.current=false;}
 },errors=>{
   setError(undefined);setInvalid(true);
   // RHF focuses invalid text inputs; option-only failures need their own target.
   const hasTextError=Boolean(errors.title||errors.description||errors.points||errors.durationMinutes||errors.startsOn||errors.endsOn||errors.scheduledTime||errors.steps);
   if(!hasTextError&&errors.childIds)firstChild.current?.focus?.();
   else if(!hasTextError&&errors.weekdays)firstDay.current?.focus?.();
 });
 const submitFrom=(top:boolean)=>{setSubmitAtTop(top);void submit();};
 const problem=(top:boolean)=>submitAtTop===top?<>{invalid&&<AccessNotice kind="error">Revise os campos e as seleções indicados antes de salvar.</AccessNotice>}{error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}</>:null;
 const field=(name:FieldPath<FormValues>,label:string,hint?:string)=><TextField control={form.control} name={name} label={label} hint={hint} pending={pending}/>;
 return <ScreenFrame logo={logo}><AccessPanel wide>
 <BrandText title>{task?'Editar tarefa':'Nova tarefa'}</BrandText>
 {task&&<>{problem(true)}<AccessAction testID="task-save-edit-shortcut" disabled={pending} onPress={()=>submitFrom(true)}>{pending?'Salvando alterações…':'Salvar alterações'}</AccessAction></>}
 <Surface>{field('title','Título')}{field('description','Instruções (opcional)')}{field('durationMinutes','Duração estimada (minutos, opcional)')}{field('points','Pontos previstos')}
 <BrandText>Os pontos só são concedidos quando a conclusão é confirmada.</BrandText></Surface>
 <Choice compact label="Categoria" values={taskCategories} selected={v.category} labels={categoryLabels} pending={pending} onChange={x=>form.setValue('category',x)}/>
 <Choice compact label="Ícone" values={taskIcons} selected={v.iconKey} labels={iconLabels} pending={pending} onChange={x=>form.setValue('iconKey',x)}/>
 <Surface tone="support"><BrandText title level={2} size={20}>Crianças atribuídas</BrandText>
 <AccessChoiceGrid label="Crianças atribuídas" error={form.formState.errors.childIds?.message} compact={false}>{family.children.map((c,i)=><AccessAction key={c.id} focusRef={i===0?rememberFocus(firstChild):undefined} selected={v.childIds.includes(c.id)} secondary={!v.childIds.includes(c.id)} disabled={pending} onPress={()=>form.setValue('childIds',v.childIds.includes(c.id)?v.childIds.filter(id=>id!==c.id):[...v.childIds,c.id],{shouldValidate:true})}>{v.childIds.includes(c.id)?'Selecionado: ':''}{c.displayName}</AccessAction>)}</AccessChoiceGrid>
 </Surface>
 <Choice label="Recorrência" values={taskRecurrences} selected={v.recurrence} labels={recurrenceLabels} pending={pending} onChange={x=>form.setValue('recurrence',x)}/>
 <Surface>{field('startsOn','Data inicial','AAAA-MM-DD no fuso da família. Se não for preenchida automaticamente, informe a data manualmente.')}
 {v.recurrence!=='once'&&field('endsOn','Data final (opcional)','AAAA-MM-DD')}
 {v.recurrence==='weekly'&&<><BrandText>Dias da semana</BrandText><AccessChoiceGrid label="Dias da semana" error={form.formState.errors.weekdays?.message}>{weekdayLabels.map((label,i)=><AccessAction key={label} focusRef={i===0?rememberFocus(firstDay):undefined} selected={v.weekdays.includes(i+1)} secondary={!v.weekdays.includes(i+1)} disabled={pending} onPress={()=>form.setValue('weekdays',v.weekdays.includes(i+1)?v.weekdays.filter(d=>d!==i+1):[...v.weekdays,i+1],{shouldValidate:true})}>{v.weekdays.includes(i+1)?'Selecionado: ':''}{label}</AccessAction>)}</AccessChoiceGrid></>}
 </Surface>
 <Choice label="Programação" values={['period','time'] as const} selected={v.schedule} labels={{period:'Período do dia',time:'Horário específico'}} pending={pending} onChange={x=>form.setValue('schedule',x)}/>
 {v.schedule==='period'?<Choice label="Período" values={taskPeriods} selected={v.dayPeriod} labels={periodLabels} pending={pending} onChange={x=>form.setValue('dayPeriod',x)}/>:<Surface>{field('scheduledTime','Horário local','HH:MM')}</Surface>}
 <Choice label="Confirmação" values={taskConfirmations} selected={v.confirmationMode} labels={confirmationLabels} pending={pending} onChange={x=>form.setValue('confirmationMode',x)}/>
 <Surface><BrandText title level={2} size={20}>Etapas opcionais</BrandText>{steps.fields.map((s,i)=><Surface key={s.id}>
 <BrandText>Etapa {i+1}</BrandText>{field(`steps.${i}.instruction`,`Instrução da etapa ${i+1}`)}{field(`steps.${i}.durationMinutes`,`Minutos da etapa ${i+1} (opcional)`)}
 <AccessAction secondary disabled={pending} onPress={()=>steps.remove(i)}>Remover etapa {i+1}</AccessAction></Surface>)}
 <AccessAction secondary disabled={pending||steps.fields.length>=50} onPress={()=>steps.append({instruction:'',durationMinutes:''})}>Adicionar etapa</AccessAction></Surface>
 {problem(false)}
 <AccessAction testID="task-save-submit" disabled={pending} onPress={()=>submitFrom(false)}>{pending?'Salvando…':'Salvar tarefa'}</AccessAction>
 <AccessAction secondary disabled={pending} onPress={onCancel}>Cancelar</AccessAction>
 </AccessPanel></ScreenFrame>;
}
function FamilyTaskList({family,profileId}:{family:FamilySummary;profileId:string}){
 const {taskDefinitions,epoch,taskEditorMemory}=useFamilyAccess();const navigation=useAppNavigation(),client=useQueryClient();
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
 const invalidate=()=>{void client.invalidateQueries({queryKey:key});void client.invalidateQueries({queryKey:['routine-week',epoch]});void client.invalidateQueries({queryKey:['routine-day',epoch]});};
 const openEditor=(task?:TaskDefinition)=>{const m:TaskEditorMemory={epoch,profileId,familyId:family.id,taskId:task?.id??null,values:valuesFor(task,family)};taskEditorMemory.current=m;setRecoveringTask(null);setEditing(m);};
 const closeEditor=(m:TaskEditorMemory)=>{if(taskEditorMemory.current===m)taskEditorMemory.current=undefined;setRecoveringTask(null);setEditing(old=>old===m?undefined:old);};
 if(editing!==undefined){
  // A recovered edit must re-read its target under the current authorized scope.
  const task=editing.taskId===null?undefined:query.data?.find(t=>t.id===editing.taskId);
  if(editing.taskId===null||task&&!recoveringTask)return <TaskEditor key={editing.taskId??'new'} family={family} task={task} memory={editing} onSaved={()=>{closeEditor(editing);invalidate();}} onCancel={()=>closeEditor(editing)}/>;
  return <ScreenFrame logo={navigation.logo}><AccessPanel wide>
   {query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:query.isPending||recoveringTask?<Feedback state="loading"/>:<AccessNotice kind="error">A tarefa não está mais disponível.</AccessNotice>}
   <AccessAction secondary onPress={()=>closeEditor(editing)}>Cancelar</AccessAction>
  </AccessPanel></ScreenFrame>;
 }
 const busy=archiveMutation.isPending||refreshMutation.isPending;
 return <ScreenFrame logo={navigation.logo}><AccessPanel wide>
 <BrandText title>Tarefas de {family.name}</BrandText>
 <Surface><BrandText title level={2} size={18}>Filtrar por criança</BrandText><AccessChoiceGrid label="Filtrar por criança"><AccessAction selected={childId===undefined} secondary={childId!==undefined} onPress={()=>setChildId(undefined)}>Todas as crianças</AccessAction>
 {family.children.map(c=><AccessAction key={c.id} selected={childId===c.id} secondary={childId!==c.id} onPress={()=>setChildId(c.id)}>{childId===c.id?'Selecionado: ':''}{c.displayName}</AccessAction>)}</AccessChoiceGrid></Surface>
 <AccessAction disabled={busy||!family.children.length} onPress={()=>openEditor()}>Nova tarefa</AccessAction>
 {!family.children.length&&<AccessNotice kind="info">Cadastre uma criança antes de criar tarefas.</AccessNotice>}
 {query.isPending?<Feedback state="loading"/>:query.isError?<Feedback state="error" retry={()=>{void query.refetch();}}/>:query.data?.length===0?<Feedback state="empty"/>:query.data?.map(task=><Surface key={task.id} tone="support">
 <BrandText title level={2} size={20}>{iconLabels[task.iconKey]} {task.title}</BrandText><BrandText>{categoryLabels[task.category]} · {recurrenceLabels[task.recurrence]} · {task.points} pontos</BrandText>
 <BrandText>{task.childIds.map(id=>family.children.find(c=>c.id===id)?.displayName??'Perfil indisponível').join(', ')}</BrandText>
 <AccessChoiceGrid label="Ações da tarefa"><AccessAction secondary disabled={busy} onPress={()=>openEditor(task)}>Editar {task.title}</AccessAction>
 <AccessAction secondary disabled={busy} onPress={()=>setArchive(task)}>Arquivar {task.title}</AccessAction></AccessChoiceGrid></Surface>)}
 {archive&&<Surface tone="attention"><BrandText title level={2} size={20}>Arquivar {archive.title}?</BrandText><BrandText>As oportunidades futuras ainda não iniciadas serão canceladas. O histórico será preservado.</BrandText>
 <AccessAction disabled={busy} onPress={async()=>{setError(undefined);try{const result=await archiveMutation.mutateAsync(archive.id);if(result.ok){setArchive(undefined);invalidate();}else setError(result.error);}catch{setError('unavailable');}}}>Confirmar arquivamento</AccessAction><AccessAction secondary disabled={busy} onPress={()=>setArchive(undefined)}>Manter tarefa</AccessAction></Surface>}
 <AccessAction secondary disabled={busy} onPress={async()=>{setRefreshed(false);setError(undefined);try{const result=await refreshMutation.mutateAsync();if(result.ok){setRefreshed(true);invalidate();}else setError(result.error);}catch{setError('unavailable');}}}>Atualizar programação</AccessAction>
 {refreshed&&<AccessNotice kind="success">Programação atualizada pelo servidor.</AccessNotice>}
 {error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}
 <AccessAction secondary onPress={()=>navigation.replace(routes.family)}>Voltar para família</AccessAction>
 </AccessPanel></ScreenFrame>;
}
export function TaskDefinitionScreen(){
 const {state,epoch,taskEditorMemory}=useFamilyAccess();const {logo}=useAppNavigation();const [familyId,setFamilyId]=useState<string|undefined>(()=>{const m=taskEditorMemory.current;return state.status==='ready'&&state.context.kind==='guardian'&&m?.epoch===epoch&&m.profileId===state.context.profile.id?m.familyId:undefined;});
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const families=state.context.families;const family=families.length===1?families[0]:families.find(f=>f.id===familyId);
 if(!family)return <ScreenFrame logo={logo}><BrandText title>Escolha a família</BrandText>{families.map(f=><AccessAction key={f.id} onPress={()=>setFamilyId(f.id)}>{f.name}</AccessAction>)}</ScreenFrame>;
 return <FamilyTaskList key={epoch+':'+state.context.profile.id+':'+family.id} family={family} profileId={state.context.profile.id}/>;
}
