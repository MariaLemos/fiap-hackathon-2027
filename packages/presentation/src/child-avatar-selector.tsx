'use client';
import { CHILD_AVATAR_KEYS, type ChildAvatarKey } from '@hackathon/core';
import { AccessChoiceGrid, RoutineAction, RoutineStack, RoutineText, brand } from '@hackathon/ui';

const labels:Record<ChildAvatarKey,string>={
 star:'Estrela',heart:'Coração',book:'Livro',sports:'Esportes',sleep:'Lua',cat:'Gato',butterfly:'Borboleta',crown:'Coroa',
};
export function ChildAvatarSelector({value,onChange,disabled=false}:{value:ChildAvatarKey;onChange:(value:ChildAvatarKey)=>void;disabled?:boolean}){
 return <RoutineStack gap={6} fullWidth testID="child-avatar-selector">
  <RoutineText bold size={16}>Ícone do perfil</RoutineText>
  <RoutineText size={13} color={brand.muted}>Escolhido: {labels[value]}</RoutineText>
  <AccessChoiceGrid label="Escolher ícone do perfil">
   {CHILD_AVATAR_KEYS.map(key=><RoutineAction key={key} testID={'child-avatar-'+key} kind="segment" icon={key} label={labels[key]}
    selected={key===value} disabled={disabled} onPress={()=>onChange(key)}/>)}
  </AccessChoiceGrid>
 </RoutineStack>;
}
