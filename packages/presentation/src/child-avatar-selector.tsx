'use client';
import type { ReactElement } from 'react';
import { CHILD_AVATAR_KEYS, type ChildAvatarKey } from '@hackathon/core';
import { AccessChoiceGrid, RoutineRow, RoutineStack, RoutineText } from '@hackathon/ui';
import { ChildAvatarOption } from './child-avatar-option';

export function ChildAvatarSelector({value,onChange,disabled=false}:{value:ChildAvatarKey;onChange:(value:ChildAvatarKey)=>void;disabled?:boolean}){
 const choice={value,onChange,disabled};
 const options:Record<ChildAvatarKey,ReactElement>={
  star:<ChildAvatarOption key="star" avatar="star" label="Estrela" testID="child-avatar-star" {...choice}/>,
  heart:<ChildAvatarOption key="heart" avatar="heart" label="Coração" testID="child-avatar-heart" {...choice}/>,
  book:<ChildAvatarOption key="book" avatar="book" label="Livro" testID="child-avatar-book" {...choice}/>,
  sports:<ChildAvatarOption key="sports" avatar="sports" label="Esportes" testID="child-avatar-sports" {...choice}/>,
  sleep:<ChildAvatarOption key="sleep" avatar="sleep" label="Lua" testID="child-avatar-sleep" {...choice}/>,
  cat:<ChildAvatarOption key="cat" avatar="cat" label="Gato" testID="child-avatar-cat" {...choice}/>,
  butterfly:<ChildAvatarOption key="butterfly" avatar="butterfly" label="Borboleta" testID="child-avatar-butterfly" {...choice}/>,
  crown:<ChildAvatarOption key="crown" avatar="crown" label="Coroa" testID="child-avatar-crown" {...choice}/>,
 };
 return <RoutineStack gap={6} fullWidth testID="child-avatar-selector">
  <RoutineText bold size={16}>Ícone do perfil</RoutineText>
  <AccessChoiceGrid label="Escolher ícone do perfil" compact={false}>
   {[CHILD_AVATAR_KEYS.slice(0,4),CHILD_AVATAR_KEYS.slice(4)].map((row,index)=><RoutineRow key={index} wrap gap={8}>
    {row.map(key=>options[key])}
   </RoutineRow>)}
  </AccessChoiceGrid>
 </RoutineStack>;
}
