'use client';
import { useCallback,useRef,type ReactNode } from 'react';
import type { ChildAvatarKey } from '@hackathon/core';
import { AdaptiveDialog,AccessField,Button,RoutineFlex,RoutineRow,RoutineStack,RoutineText,brand,type FieldControl } from '@hackathon/ui';
import { ChildAvatarSelector } from '../child-avatar-selector';
import type { FormAction } from './access-view-types';
import { Problem } from './problem';
import { Pending } from './pending';

export function ChildCreationDialog({open,background,childName,avatarKey,onAvatarChange,pending=false,errorCode,onSubmit,onCancel}:FormAction&{
 open:boolean;background:ReactNode;childName:FieldControl;avatarKey:ChildAvatarKey;onAvatarChange?:(value:ChildAvatarKey)=>void;onCancel:()=>void;
}){
 const fieldRef=useRef<{focus?:()=>void}|null>(null);
 const focusName=useCallback(()=>{fieldRef.current?.focus?.();},[]);
 return <AdaptiveDialog open={open} label="Adicionar criança" testID="family-child-dialog" background={background}
  dismissDisabled={pending} onDismiss={onCancel} onInitialFocus={focusName}>
  <RoutineStack gap={16} testID="family-child-form">
   <RoutineStack gap={4}>
    <RoutineRow gap={8}>
     <RoutineFlex><RoutineText heading bold size={24} color={brand.primary}>Adicionar criança</RoutineText></RoutineFlex>
     <Button variant="icon" icon="close" label="Fechar cadastro" compact disabled={pending} onPress={onCancel} testID="family-child-close"/>
    </RoutineRow>
    <RoutineText size={14} color={brand.muted}>Crie um perfil para sua criança.</RoutineText>
   </RoutineStack>
   <AccessField label="Nome da criança" placeholder="Nome" testID="child-name" field={{...childName,inputRef:node=>{
    fieldRef.current=node as typeof fieldRef.current;childName.inputRef?.(node);
   }}} disabled={pending} onSubmit={onSubmit} required />
   {onAvatarChange&&<ChildAvatarSelector value={avatarKey} onChange={onAvatarChange} disabled={pending}/>}
   <RoutineText size={14} color={brand.muted}>Não é necessário informar e-mail ou senha da criança.</RoutineText>
   <Problem errorCode={errorCode}/><Pending pending={pending}/>
   <RoutineRow wrap gap={8}>
    <RoutineFlex basis={116}><Button variant="secondary" disabled={pending} onPress={onCancel} testID="family-child-cancel">Cancelar</Button></RoutineFlex>
    <RoutineFlex basis={116}><Button label={pending?'Aguarde…':'Cadastrar criança'} disabled={pending} onPress={onSubmit} testID="family-child-submit">{pending?'Aguarde…':'Cadastrar criança'}</Button></RoutineFlex>
   </RoutineRow>
  </RoutineStack>
 </AdaptiveDialog>;
}
