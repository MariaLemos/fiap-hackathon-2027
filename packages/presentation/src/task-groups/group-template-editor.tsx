'use client';
import { useEffect } from 'react';
import { useForm,useFieldArray,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { taskCategories,taskIcons,taskConfirmations,validTaskGroupTemplateDraft,type TaskGroupTemplate,type TaskGroupTemplateDraft,type Result } from '@hackathon/core';
import { RoutineAction,RoutineBox,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { templateSchema,templateValues,toTemplate,categoryLabels,iconLabels,confirmationLabels,copyTemplateValues,type GroupEditorMemory,type TemplateValues } from './editor-form';
import { Field } from './field';
import { Choice } from './choice';
import { useEditorSubmit } from './use-editor-submit';
import { Problems } from './problems';
export function GroupTemplateEditor({template,memory,execute,onSaved,onCancel}:{template?:TaskGroupTemplate;memory?:Extract<GroupEditorMemory,{kind:'template'}>;execute:(draft:TaskGroupTemplateDraft)=>Promise<Result<TaskGroupTemplate>>;onSaved:()=>void;onCancel:()=>void}){
 const form=useForm<TemplateValues>({resolver:zodResolver(templateSchema),defaultValues:memory?copyTemplateValues(memory.values):templateValues(template),mode:'onTouched'}),v=form.watch(),action=useEditorSubmit(execute,onSaved),{pending}=action;
 useEffect(()=>{if(!memory)return;const sub=form.watch(()=>{memory.values=copyTemplateValues(form.getValues());});return ()=>sub.unsubscribe();},[form.watch,form.getValues,memory]);
 const steps=useFieldArray({control:form.control,name:'steps'});
 const field=(name:FieldPath<TemplateValues>,label:string,numeric=false)=><Field control={form.control} name={name} label={label} pending={pending} numeric={numeric} required={name==='title'||name==='points'||name.endsWith('.instruction')}/>;
 return <RoutineStack gap={16} fullWidth testID="group-template-editor">
  <RoutineText heading bold size={26}>{template?'Editar modelo de atividade':'Novo modelo de atividade'}</RoutineText>
  <RoutineBox padding={16}>
   <RoutineText size={14} color={brand.muted}>Este modelo não cria uma tarefa agendada por si só. Você poderá usá-lo nos grupos.</RoutineText>
   {field('title','Título')}{field('description','Instruções (opcional)')}{field('durationMinutes','Duração estimada (minutos, opcional)',true)}{field('points','Pontos previstos',true)}
   <Choice label="Categoria" values={taskCategories} selected={v.category} labels={categoryLabels} pending={pending} onChange={value=>form.setValue('category',value)}/>
   <Choice label="Ícone" values={taskIcons} selected={v.iconKey} labels={iconLabels} pending={pending} onChange={value=>form.setValue('iconKey',value)}/>
   <Choice label="Confirmação" values={taskConfirmations} selected={v.confirmationMode} labels={confirmationLabels} pending={pending} onChange={value=>form.setValue('confirmationMode',value)}/>
  </RoutineBox>
  <RoutineBox padding={16}><RoutineText heading bold size={18}>Etapas opcionais</RoutineText>
   {steps.fields.map((step,index)=><RoutineBox key={step.id}>
    <RoutineText bold>Etapa {index+1}</RoutineText>
    {field(`steps.${index}.instruction`,`Instrução da etapa ${index+1}`)}
    {field(`steps.${index}.durationMinutes`,`Minutos da etapa ${index+1} (opcional)`,true)}
    <RoutineAction kind="outline" label={'Remover etapa '+(index+1)} disabled={pending} onPress={()=>steps.remove(index)}/>
   </RoutineBox>)}
   <RoutineAction kind="soft" label="Adicionar etapa" disabled={pending||steps.fields.length>=50} onPress={()=>steps.append({instruction:'',durationMinutes:''})}/>
  </RoutineBox>
  <Problems error={action.error} invalid={action.invalid}/>
  <RoutineAction kind="primary" label={pending?'Salvando…':'Salvar modelo'} disabled={pending} onPress={()=>{void form.handleSubmit(values=>{const draft=toTemplate(values);void action.submit(draft,validTaskGroupTemplateDraft(draft));},()=>action.setInvalid(true))();}}/>
  <RoutineAction label="Cancelar" disabled={pending} onPress={onCancel}/>
 </RoutineStack>;
}
