'use client';
import { useEffect,useState } from 'react';
import { useForm,type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Reward } from '@hackathon/core';
import { Button,Card,ChoiceGroup,Heading,RoutineRow,RoutineStack } from '@hackathon/ui';
import { Field } from '../task-groups/field';
import { rewardEditorSchema,rewardEditorValues,rewardIconChoices,rewardIconLabels,toRewardDraft,type RewardEditorValues,type RewardEditorDraft } from './reward-editor-form';

export function RewardEditor({reward,pending,onSave,onCancel}:{
 reward?:Reward;pending:boolean;onSave:(draft:RewardEditorDraft)=>void;onCancel:()=>void;
}){
 const form=useForm<RewardEditorValues>({resolver:zodResolver(rewardEditorSchema),defaultValues:rewardEditorValues(reward),mode:'onTouched',shouldFocusError:false});
 const [focusTarget,setFocusTarget]=useState<FieldPath<RewardEditorValues>|undefined>(()=>typeof document!=='undefined'?'title':undefined);
 useEffect(()=>{if(focusTarget&&!pending){form.setFocus(focusTarget);setFocusTarget(undefined);}},[focusTarget,pending,form.setFocus]);
 const submit=()=>{void form.handleSubmit(values=>onSave(toRewardDraft(values)),errors=>{
  if(errors.title)setFocusTarget('title');
  else if(errors.description)setFocusTarget('description');
  else if(errors.cost)setFocusTarget('cost');
 })();};
 const iconChoice=form.watch('iconChoice');
 return <Card testID="reward-editor" gap={16}>
  <Heading size={20} level={2}>{reward?'Editar recompensa':'Nova recompensa'}</Heading>
  <RoutineStack gap={12}>
    <Field control={form.control} name="title" label="Nome" placeholder="Ex.: Escolher o filme" required pending={pending} testPrefix="reward"/>
    <Field control={form.control} name="description" label="Descrição (opcional)" placeholder="O que a recompensa inclui?" pending={pending} testPrefix="reward"/>
    <Field control={form.control} name="cost" label="Pontos necessários" numeric required pending={pending} hint="Escolha um valor maior que zero." testPrefix="reward"/>
    <ChoiceGroup label="Ícone" values={rewardIconChoices} labels={rewardIconLabels} selected={iconChoice}
      onChange={value=>form.setValue('iconChoice',value,{shouldValidate:true})} pending={pending}/>
  </RoutineStack>
  <RoutineRow gap={8} wrap>
    <Button variant="primary" flex disabled={pending} onPress={submit} testID="reward-editor-save">{pending?'Salvando…':'Salvar'}</Button>
    <Button variant="secondary" flex disabled={pending} onPress={onCancel}>Cancelar</Button>
  </RoutineRow>
 </Card>;
}
