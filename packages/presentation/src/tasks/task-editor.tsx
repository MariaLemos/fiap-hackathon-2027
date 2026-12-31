'use client';
import { useState,useRef,useEffect } from 'react';
import { useForm,useFieldArray,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { taskCategories,taskIcons,taskRecurrences,taskPeriods,taskConfirmations,validTaskDraft,type TaskDraft,type TaskDefinition,type FamilySummary,type AccessError } from '@hackathon/core';
import { AccessAction,AccessNotice,AccessChoiceGrid,BrandText,ScreenFrame,AccessPanel,Surface } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation } from '../navigation';
import { accessErrorMessage } from '../family-access-views';
import { categoryLabels,iconLabels,recurrenceLabels,periodLabels,confirmationLabels,weekdayLabels } from './task-labels';
import { schema,copyValues,toDraft,type FormValues,type TaskEditorMemory } from './task-editor-form';
import { TextField } from './text-field';
import { Choice } from './choice';
export function TaskEditor({family,task,memory,onSaved,onCancel}:{family:FamilySummary;task?:TaskDefinition;memory:TaskEditorMemory;onSaved:()=>void;onCancel:()=>void}) {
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
