'use client';
import { useEffect,useState } from 'react';
import { useForm,useFieldArray,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { taskConfirmations,validTaskGroupTemplateDraft,type TaskGroupTemplate,type TaskGroupTemplateDraft,type Result } from '@hackathon/core';
import { DisclosureField,RoutineAction,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { templateSchema,templateValues,toTemplate,confirmationLabels,copyTemplateValues,type GroupEditorMemory,type TemplateValues } from './editor-form';
import { Field } from './field';
import { Choice } from './choice';
import { useEditorSubmit } from './use-editor-submit';
import { Problems } from './problems';
import { TaskCategoryDifficulty } from '../tasks/task-category-difficulty';
import { categoryIcon,valuesFirstStepError } from '../tasks/task-authoring-options';
export function GroupTemplateEditor({template,memory,execute,onSaved,onCancel}:{template?:TaskGroupTemplate;memory?:Extract<GroupEditorMemory,{kind:'template'}>;execute:(draft:TaskGroupTemplateDraft)=>Promise<Result<TaskGroupTemplate>>;onSaved:()=>void;onCancel:()=>void}){
 const form=useForm<TemplateValues>({resolver:zodResolver(templateSchema),defaultValues:memory?copyTemplateValues(memory.values):templateValues(template),mode:'onTouched',shouldFocusError:false}),v=form.watch(),action=useEditorSubmit(execute,onSaved),{pending}=action;
 useEffect(()=>{if(!memory)return;const sub=form.watch(()=>{memory.values=copyTemplateValues(form.getValues());});return ()=>sub.unsubscribe();},[form.watch,form.getValues,memory]);
 const [customOpen,setCustomOpen]=useState(false),[focusTarget,setFocusTarget]=useState<FieldPath<TemplateValues>>();
 useEffect(()=>{if(focusTarget){form.setFocus(focusTarget);setFocusTarget(undefined);}},[focusTarget,customOpen,form.setFocus]);
 const steps=useFieldArray({control:form.control,name:'steps'});
 const field=(name:FieldPath<TemplateValues>,label:string,numeric=false)=><Field control={form.control} name={name} label={label} pending={pending} numeric={numeric} required={name==='title'||name==='points'||name.endsWith('.instruction')}/>;
 return <RoutineStack gap={16} fullWidth testID="group-template-editor">
  <RoutineText heading bold size={26}>{template?'Editar modelo de atividade':'Novo modelo de atividade'}</RoutineText>
  <RoutineStack gap={8}>
   <RoutineText size={14} color={brand.muted}>Este modelo não cria uma tarefa agendada por si só. Você poderá usá-lo nos grupos.</RoutineText>
   {field('title','Título')}
  </RoutineStack>
  <TaskCategoryDifficulty category={v.category} icon={v.iconKey} points={v.points} pending={pending} onCategory={value=>{if(value!==v.category){form.setValue('category',value);form.setValue('iconKey',categoryIcon[value]);}}} onPoints={value=>form.setValue('points',value)}/>
  <RoutineStack gap={4}><DisclosureField bare label="Personalizar tarefa" value="Personalizar tarefa" expanded={customOpen} testID="group-template-customize" disabled={pending} onPress={()=>setCustomOpen(open=>!open)}/>
   <RoutineText color={brand.muted} size={14}>{confirmationLabels[v.confirmationMode]}</RoutineText>
   <RoutineText color={brand.muted} size={14}>Instruções, duração e etapas (opcionais)</RoutineText>
  </RoutineStack>
  {customOpen&&<>
  <RoutineStack gap={12}>
   {field('description','Instruções (opcional)')}{field('durationMinutes','Duração estimada (minutos, opcional)',true)}
   <Choice label="Confirmação" values={taskConfirmations} selected={v.confirmationMode} labels={confirmationLabels} pending={pending} onChange={value=>form.setValue('confirmationMode',value)}/>
  </RoutineStack>
  <RoutineStack gap={12}><RoutineText heading bold size={18}>Etapas opcionais</RoutineText>
   {steps.fields.map((step,index)=><RoutineStack key={step.id} gap={8}>
    <RoutineText bold>Etapa {index+1}</RoutineText>
    {field(`steps.${index}.instruction`,`Instrução da etapa ${index+1}`)}
    {field(`steps.${index}.durationMinutes`,`Minutos da etapa ${index+1} (opcional)`,true)}
    <RoutineAction kind="outline" label={'Remover etapa '+(index+1)} disabled={pending} onPress={()=>steps.remove(index)}/>
   </RoutineStack>)}
   <RoutineAction kind="soft" label="Adicionar etapa" disabled={pending||steps.fields.length>=50} onPress={()=>steps.append({instruction:'',durationMinutes:''})}/>
  </RoutineStack>
  </>}
  <Problems error={action.error} invalid={action.invalid}/>
  <RoutineAction kind="primary" label={pending?'Salvando…':'Salvar modelo'} disabled={pending} onPress={()=>{void form.handleSubmit(values=>{const draft=toTemplate(values);void action.submit(draft,validTaskGroupTemplateDraft(draft));},errors=>{action.setInvalid(true);if(errors.title)setFocusTarget('title');else if(errors.description||errors.durationMinutes||errors.steps){
    setCustomOpen(true);
    if(errors.description)setFocusTarget('description');else if(errors.durationMinutes)setFocusTarget('durationMinutes');
    else {const first=valuesFirstStepError(errors.steps);if(first)setFocusTarget(`steps.${first.index}.${first.field}`);}
   }})();}}/>
  <RoutineAction label="Cancelar" disabled={pending} onPress={onCancel}/>
 </RoutineStack>;
}
