'use client';
import { useState,useRef,useEffect } from 'react';
import { useForm,useFieldArray,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { taskRecurrences,taskPeriods,taskConfirmations,validTaskDraft,validLocalDate,type TaskDraft,type TaskDefinition,type FamilySummary,type AccessError } from '@hackathon/core';
import { AccessAction,AccessNotice,AccessChoiceGrid,Heading,ScreenFrame,AccessPanel,RoutineStack,RoutineRow,RoutineFlex,RoutineText,DisclosureField,Button,SegmentOption,brand } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation } from '../navigation';
import { accessErrorMessage } from '../family-access-views';
import { recurrenceLabels,periodLabels,confirmationLabels,weekdayLabels } from './task-labels';
import { schema,copyValues,toDraft,todayInFamily,type FormValues,type TaskEditorMemory } from './task-editor-form';
import { TextField } from './text-field';
import { Choice } from './choice';
import { TaskCategoryDifficulty } from './task-category-difficulty';
import { categoryIcon,valuesFirstStepError } from './task-authoring-options';
export function TaskEditor({family,task,memory,onSaved,onCancel}:{family:FamilySummary;task?:TaskDefinition;memory:TaskEditorMemory;onSaved:()=>void;onCancel:()=>void}) {
 const {taskDefinitions}=useFamilyAccess(); const {logo,compactLogo}=useAppNavigation();
 const form=useForm<FormValues>({resolver:zodResolver(schema),defaultValues:copyValues(memory.values),mode:'onTouched',shouldFocusError:false});
 // Capture each edit before a transient authorization failure can unmount the screen.
 // Mutate only this slot; retired sessions cannot repopulate the provider ref.
 useEffect(()=>{const sub=form.watch(()=>{memory.values=copyValues(form.getValues());});return ()=>sub.unsubscribe();},[form.watch,form.getValues,memory]);
 const steps=useFieldArray({control:form.control,name:'steps'});
 const [error,setError]=useState<AccessError>();const busy=useRef(false);
 const [customOpen,setCustomOpen]=useState(false),[dateOpen,setDateOpen]=useState(false),[timeOpen,setTimeOpen]=useState(false),[repeatOpen,setRepeatOpen]=useState(false),[invalid,setInvalid]=useState(false);
 const [focusTarget,setFocusTarget]=useState<FieldPath<FormValues>|'child'|'day'>();
 const firstChild=useRef<{focus?:()=>void}|null>(null),firstDay=useRef<{focus?:()=>void}|null>(null);
 useEffect(()=>{if(!focusTarget)return;const target=focusTarget;setFocusTarget(undefined);
 if(target==='child')firstChild.current?.focus?.();else if(target==='day')firstDay.current?.focus?.();else form.setFocus(target);
 },[focusTarget,customOpen,dateOpen,timeOpen,repeatOpen,form.setFocus]);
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
   // Focus the first invalid visible field after any collapsed details have mounted.
   if(errors.title)setFocusTarget('title');
   else if(errors.childIds)setFocusTarget('child');
   else if(errors.startsOn){setDateOpen(true);setFocusTarget('startsOn');}
   else if(errors.scheduledTime){setTimeOpen(true);setFocusTarget('scheduledTime');}
   else if(errors.endsOn){setRepeatOpen(true);setFocusTarget('endsOn');}
   else if(errors.weekdays){setRepeatOpen(true);setFocusTarget('day');}
   else if(errors.description||errors.durationMinutes||errors.steps){
    setCustomOpen(true);
    if(errors.description)setFocusTarget('description');
    else if(errors.durationMinutes)setFocusTarget('durationMinutes');
    else {const index=valuesFirstStepError(errors.steps);if(index!==undefined)setFocusTarget(`steps.${index.index}.${index.field}`);}
   }
 });
 const problem=<>{invalid&&<AccessNotice kind="error">Revise os campos e as seleções indicados antes de salvar.</AccessNotice>}{error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}</>;
 const field=(name:FieldPath<FormValues>,label:string,hint?:string,placeholder?:string)=><TextField control={form.control} name={name} label={label} hint={hint} placeholder={placeholder} pending={pending}/>;
 const today=todayInFamily(family.timezone),dateText=validLocalDate(v.startsOn)?(v.startsOn===today?'Hoje, ':'')+v.startsOn.split('-').reverse().join('/'):'Informe a data inicial';
 return <ScreenFrame logo={compactLogo??logo} compact><AccessPanel>
 <RoutineStack gap={10} fullWidth testID="task-quick-form">
 <Heading size={28}>{task?'Editar tarefa':'Nova tarefa'}</Heading>
 {field('title','Título',undefined,'Ex.: Preparar mochila')}
 <TaskCategoryDifficulty category={v.category} icon={v.iconKey} points={v.points} pending={pending} onCategory={x=>{if(x!==v.category){form.setValue('category',x);form.setValue('iconKey',categoryIcon[x]);}}} onPoints={x=>form.setValue('points',x)}/>
 <RoutineStack gap={8}><RoutineText bold>Para quem?</RoutineText>
 <AccessChoiceGrid label="Crianças atribuídas" error={form.formState.errors.childIds?.message}>{family.children.map((c,i)=><SegmentOption key={c.id} appearance="outlined" label={c.displayName} focusRef={i===0?rememberFocus(firstChild):undefined} selected={v.childIds.includes(c.id)} disabled={pending} onPress={()=>form.setValue('childIds',v.childIds.includes(c.id)?v.childIds.filter(id=>id!==c.id):[...v.childIds,c.id],{shouldValidate:true})}/>)}</AccessChoiceGrid>
 </RoutineStack>
 <RoutineStack gap={8}><RoutineText bold>Quando?</RoutineText>
 <DisclosureField label={'Data inicial: '+dateText} value={dateText} icon="calendar" expanded={dateOpen} testID="task-date-toggle" disabled={pending} onPress={()=>setDateOpen(open=>!open)}/>
 {dateOpen&&field('startsOn','Data inicial','AAAA-MM-DD no fuso da família. Se não for preenchida automaticamente, informe a data manualmente.')}
 <RoutineRow gap={8}>{taskPeriods.map(period=><RoutineFlex key={period}><SegmentOption appearance="outlined" compact label={periodLabels[period]} selected={v.schedule==='period'&&v.dayPeriod===period} disabled={pending} onPress={()=>{form.setValue('dayPeriod',period);form.setValue('schedule','period');setTimeOpen(false);}}/></RoutineFlex>)}</RoutineRow>
 <RoutineRow gap={4}><RoutineFlex><Button variant="link" compact flush expanded={timeOpen} testID="task-time-toggle" disabled={pending} onPress={()=>{if(v.schedule!=='time'){form.setValue('schedule','time');setTimeOpen(true);}else setTimeOpen(open=>!open);}}>{v.schedule==='time'&&v.scheduledTime?'Horário · '+v.scheduledTime:'Horário específico'}</Button></RoutineFlex>
 <RoutineFlex><Button variant="link" compact flush expanded={repeatOpen} testID="task-repeat-toggle" disabled={pending} onPress={()=>setRepeatOpen(open=>!open)}>Repetir · {recurrenceLabels[v.recurrence]}</Button></RoutineFlex></RoutineRow>
 {timeOpen&&v.schedule==='time'&&field('scheduledTime','Horário local','HH:MM')}
 {repeatOpen&&<RoutineStack gap={8}><Choice compact label="Recorrência" values={taskRecurrences} selected={v.recurrence} labels={recurrenceLabels} pending={pending} onChange={x=>form.setValue('recurrence',x)}/>
 {v.recurrence!=='once'&&field('endsOn','Data final (opcional)','AAAA-MM-DD')}
 {v.recurrence==='weekly'&&<><RoutineText bold>Dias da semana</RoutineText><AccessChoiceGrid label="Dias da semana" error={form.formState.errors.weekdays?.message}>{weekdayLabels.map((label,i)=><SegmentOption key={label} appearance="outlined" label={label} focusRef={i===0?rememberFocus(firstDay):undefined} selected={v.weekdays.includes(i+1)} disabled={pending} onPress={()=>form.setValue('weekdays',v.weekdays.includes(i+1)?v.weekdays.filter(d=>d!==i+1):[...v.weekdays,i+1],{shouldValidate:true})}/>)}</AccessChoiceGrid></>}
 </RoutineStack>}
 </RoutineStack>
 <RoutineStack gap={4}><DisclosureField bare label="Personalizar tarefa" value="Personalizar tarefa" expanded={customOpen} testID="task-customize" disabled={pending} onPress={()=>setCustomOpen(x=>!x)}/>
 <RoutineText color={brand.muted} size={14}>{confirmationLabels[v.confirmationMode]}</RoutineText><RoutineText color={brand.muted} size={14}>Instruções, duração e etapas (opcionais)</RoutineText></RoutineStack>
 {customOpen&&<RoutineStack gap={12}>
 <Choice compact label="Confirmação" values={taskConfirmations} selected={v.confirmationMode} labels={confirmationLabels} pending={pending} onChange={x=>form.setValue('confirmationMode',x)}/>
 {field('description','Instruções (opcional)')}{field('durationMinutes','Duração estimada (minutos, opcional)')}
 <RoutineText bold>Etapas opcionais</RoutineText>{steps.fields.map((s,i)=><RoutineStack key={s.id} gap={8}>
 <RoutineText bold>Etapa {i+1}</RoutineText>{field(`steps.${i}.instruction`,`Instrução da etapa ${i+1}`)}{field(`steps.${i}.durationMinutes`,`Minutos da etapa ${i+1} (opcional)`)}
 <Button variant="link" compact disabled={pending} onPress={()=>steps.remove(i)}>Remover etapa {i+1}</Button></RoutineStack>)}
 <AccessAction secondary disabled={pending||steps.fields.length>=50} onPress={()=>steps.append({instruction:'',durationMinutes:''})}>Adicionar etapa</AccessAction></RoutineStack>}
 {problem}
 <Button variant="primary" testID="task-save-submit" disabled={pending} onPress={()=>{void submit();}}>{pending?'Salvando…':task?'Salvar alterações':'Salvar tarefa'}</Button>
 <Button variant="link" disabled={pending} onPress={onCancel}>Cancelar</Button>
 </RoutineStack></AccessPanel></ScreenFrame>;
}
