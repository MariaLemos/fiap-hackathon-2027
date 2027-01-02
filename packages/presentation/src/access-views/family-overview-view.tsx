'use client';
import { useEffect,useRef,type ReactNode } from 'react';
import { isChildAvatarKey,type ChildAvatarKey } from '@hackathon/core';
import { AccessAction,AccessNotice,type FieldControl,RoutineFrame,RoutineStack,RoutineText,RoutineBox,RoutineAction,brand,useRoutineWide,FamilyOverviewColumns,FamilyProfileRow,FamilyOverviewBanner } from '@hackathon/ui';
import { ChildCreationDialog } from './child-creation-dialog';
import type { Frame,FormAction,ChildCardView } from './access-view-types';
export function FamilyOverviewView({ logo, familyName, guardianName, children, childName, pending = false, errorCode, onSubmit, onOpenPairing, onSignOut, onChooseFamily, onSettings, onWeek, onRewards, childFormOpen, onOpenChildForm, onCancelChildForm, todayPreview, avatarKey="star", onAvatarChange }: Frame & FormAction & {
  familyName: string; guardianName: string; children: readonly ChildCardView[]; childName: FieldControl;
  onOpenPairing: (childId: string) => void; onSignOut: () => void; onChooseFamily?: () => void; onSettings?: () => void; onWeek?:()=>void; onRewards?:()=>void;
  childFormOpen: boolean; onOpenChildForm: ()=>void; onCancelChildForm: ()=>void; todayPreview?: ReactNode; avatarKey?: ChildAvatarKey; onAvatarChange?:(value:ChildAvatarKey)=>void;
}) {
  const wide=useRoutineWide();
  const toggle=useRef<{focus?:()=>void}|null>(null),wasOpen=useRef(childFormOpen);
  useEffect(()=>{
    if(wasOpen.current&&!childFormOpen)toggle.current?.focus?.();
    wasOpen.current=childFormOpen;
  },[childFormOpen]);
  const profiles=<RoutineBox padding={wide?20:16} fill={brand.surface} testID="family-profiles-panel">
    <RoutineText heading bold size={20} color={brand.primary}>Perfis das crianças</RoutineText>
    {children.length === 0 ? <AccessNotice kind="info">Nenhum perfil cadastrado. Use Adicionar criança para criar o primeiro perfil.</AccessNotice> :
      <RoutineStack gap={10}>{children.map((child,index)=><FamilyProfileRow key={child.id} index={index} name={child.displayName} avatarKey={isChildAvatarKey(child.avatarKey)?child.avatarKey:"star"} disabled={pending}
        onOpen={()=>onOpenPairing(child.id)}/>)}</RoutineStack>}
    <AccessAction testID="family-add-child" expanded={childFormOpen} focusRef={node=>{toggle.current=node as typeof toggle.current;}}
      disabled={pending} onPress={onOpenChildForm}>Adicionar criança</AccessAction>
  </RoutineBox>;
  const create=<RoutineBox padding={wide?20:16} fill={brand.panelLavender} testID="family-create-panel">
    {todayPreview??<RoutineText heading bold size={20} color={brand.primary}>Em família</RoutineText>}
    {onWeek&&<RoutineAction kind="outline" label="Painel semanal" icon="calendar" disabled={pending} onPress={onWeek}/>}
    {onRewards&&<RoutineAction kind="outline" label="Gerenciar recompensas" icon="gift" testID="family-rewards" disabled={pending} onPress={onRewards}/>}
    {onChooseFamily&&<RoutineAction kind="outline" label="Escolher outra família" disabled={pending} onPress={onChooseFamily}/>}
  </RoutineBox>;
  return <ChildCreationDialog open={childFormOpen} childName={childName} avatarKey={avatarKey} onAvatarChange={onAvatarChange}
    pending={pending} errorCode={errorCode} onSubmit={onSubmit} onCancel={onCancelChildForm} background={<RoutineFrame logo={logo}>
    <FamilyOverviewBanner name={familyName} guardianName={guardianName} actions={<>
      {onSettings&&<RoutineAction kind="banner-icon" label="Configurações" display="" icon="settings" testID="family-settings" disabled={pending} onPress={onSettings}/>}
      <RoutineAction kind="banner-icon" label="Sair da conta" display="" icon="exit" testID="family-signout" disabled={pending} onPress={onSignOut}/>
    </>}/>
    <FamilyOverviewColumns profiles={profiles} create={create}/>
  </RoutineFrame>}/>
}

