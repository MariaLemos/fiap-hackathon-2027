'use client';
import { useEffect } from 'react';
import { useForm,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { taskGroupModes,taskRecurrences,taskPeriods,validTaskGroupDraft,type FamilySummary,type TaskGroupDefinition,type TaskGroupTemplate,type TaskGroupDraft,type Result } from '@hackathon/core';
import { AccessChoiceGrid,RoutineAction,RoutineBox,RoutineRow,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { groupSchema,groupValues,toGroup,groupModeLabels,groupRecurrenceLabels,groupPeriodLabels,weekdays,copyGroupValues,type GroupEditorMemory,type GroupValues } from './editor-form';
import { Field } from './field';
import { Choice } from './choice';
import { useEditorSubmit } from './use-editor-submit';
import { Problems } from './problems';
export function GroupEditor({family,group,templates,memory,execute,onSaved,onCancel}:{family:FamilySummary;group?:TaskGroupDefinition;templates:TaskGroupTemplate[];memory?:Extract<GroupEditorMemory,{kind:'group'}>;execute:(draft:TaskGroupDraft)=>Promise<Result<TaskGroupDefinition>>;onSaved:()=>void;onCancel:()=>void}){
 const form=useForm<GroupValues>({resolver:zodResolver(groupSchema),defaultValues:memory?copyGroupValues(memory.values):groupValues(family,group),mode:'onTouched'}),v=form.watch();
 useEffect(()=>{if(!memory)return;const sub=form.watch(()=>{memory.values=copyGroupValues(form.getValues());});return ()=>sub.unsubscribe();},[form.watch,form.getValues,memory]);
 const action=useEditorSubmit(execute,onSaved),{pending}=action,errors=form.formState.errors;
 const field=(name:FieldPath<GroupValues>,label:string,hint?:string)=><Field control={form.control} name={name} label={label} pending={pending} hint={hint} required={name==='title'||name==='startsOn'||name==='scheduledTime'}/>;
 const selectItem=(id:string)=>form.setValue('itemTaskIds',v.itemTaskIds.includes(id)?v.itemTaskIds.filter(x=>x!==id):[...v.itemTaskIds,id],{shouldValidate:true});
 const moveItem=(index:number,delta:number)=>{const order=[...v.itemTaskIds],to=index+delta;if(to<0||to>=order.length)return;[order[to],order[index]]=[order[index],order[to]];form.setValue('itemTaskIds',order);};
 return <RoutineStack gap={16} fullWidth testID="group-editor">
  <RoutineText heading bold size={26}>{group?'Editar grupo':'Novo grupo de escolhas'}</RoutineText>
  <RoutineBox padding={16}>{field('title','Título do grupo')}
   <Choice label="Tipo de escolha" values={taskGroupModes} selected={v.mode} labels={groupModeLabels} pending={pending} onChange={mode=>form.setValue('mode',mode,{shouldValidate:true})}/>
   <RoutineText size={14} color={brand.muted}>{v.mode==='choose_one'?'A criança fará apenas uma das três alternativas.':'A criança pode organizar a sequência das atividades.'}</RoutineText>
  </RoutineBox>
  <RoutineBox padding={16}>
   <RoutineText heading bold size={18}>Atividades do grupo</RoutineText>
   <RoutineText size={14} color={brand.muted}>Escolhidas: {v.itemTaskIds.length}{v.mode==='choose_one'?' de 3':''}</RoutineText>
   <AccessChoiceGrid label="Atividades do grupo" error={errors.itemTaskIds?.message} compact={false}>{templates.map(template=>
    <RoutineAction key={template.id} kind="segment" selected={v.itemTaskIds.includes(template.id)} label={template.title} disabled={pending||!v.itemTaskIds.includes(template.id)&&v.mode==='choose_one'&&v.itemTaskIds.length>=3} onPress={()=>selectItem(template.id)}/>)}</AccessChoiceGrid>
   {v.itemTaskIds.map((id,index)=><RoutineBox key={id} fill={brand.lavender} outlined={false}>
    <RoutineText bold size={14}>{index+1}. {templates.find(t=>t.id===id)?.title??'Atividade indisponível'}</RoutineText>
    <RoutineRow wrap gap={6}>
     <RoutineAction flex kind="outline" label={'Subir item '+(index+1)} display="Subir" disabled={pending||index===0} onPress={()=>moveItem(index,-1)}/>
     <RoutineAction flex kind="outline" label={'Descer item '+(index+1)} display="Descer" disabled={pending||index===v.itemTaskIds.length-1} onPress={()=>moveItem(index,1)}/>
     <RoutineAction flex kind="plain" label={'Remover item '+(index+1)} display="Remover" disabled={pending} onPress={()=>selectItem(id)}/>
    </RoutineRow>
   </RoutineBox>)}
  </RoutineBox>
  <RoutineBox padding={16}><RoutineText heading bold size={18}>Crianças atribuídas</RoutineText>
   <AccessChoiceGrid label="Crianças atribuídas" error={errors.childIds?.message} compact={false}>{family.children.map(child=>
    <RoutineAction kind="segment" key={child.id} selected={v.childIds.includes(child.id)} label={child.displayName} disabled={pending} onPress={()=>form.setValue('childIds',v.childIds.includes(child.id)?v.childIds.filter(x=>x!==child.id):[...v.childIds,child.id],{shouldValidate:true})}/>)}</AccessChoiceGrid>
  </RoutineBox>
  <RoutineBox padding={16}><Choice label="Recorrência" values={taskRecurrences} selected={v.recurrence} labels={groupRecurrenceLabels} pending={pending} onChange={value=>form.setValue('recurrence',value)}/>
   {field('startsOn','Data inicial','AAAA-MM-DD no fuso da família. Se a data não aparecer, informe manualmente.')}
   {v.recurrence!=='once'&&field('endsOn','Data final (opcional)','AAAA-MM-DD')}
   {v.recurrence==='weekly'&&<AccessChoiceGrid label="Dias da semana" error={errors.weekdays?.message}>{weekdays.map((label,index)=><RoutineAction key={label} kind="segment" selected={v.weekdays.includes(index+1)} label={label} disabled={pending} onPress={()=>form.setValue('weekdays',v.weekdays.includes(index+1)?v.weekdays.filter(x=>x!==index+1):[...v.weekdays,index+1],{shouldValidate:true})}/>)}</AccessChoiceGrid>}
   <Choice label="Programação" values={['period','time'] as const} selected={v.schedule} labels={{period:'Período do dia',time:'Horário específico'}} pending={pending} onChange={value=>form.setValue('schedule',value)}/>
   {v.schedule==='period'?<Choice label="Período" values={taskPeriods} selected={v.dayPeriod} labels={groupPeriodLabels} pending={pending} onChange={value=>form.setValue('dayPeriod',value)}/>:field('scheduledTime','Horário local','HH:MM')}
  </RoutineBox>
  <Problems error={action.error} invalid={action.invalid}/>
  <RoutineAction kind="primary" label={pending?'Salvando…':'Salvar grupo'} disabled={pending} onPress={()=>{void form.handleSubmit(values=>{const draft=toGroup(values);void action.submit(draft,validTaskGroupDraft(draft));},()=>action.setInvalid(true))();}}/>
  <RoutineAction label="Cancelar" disabled={pending} onPress={onCancel}/>
 </RoutineStack>;
}
