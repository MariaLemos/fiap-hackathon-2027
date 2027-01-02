'use client';
import { CHILD_AVATAR_KEYS, type ChildAvatarKey } from '@hackathon/core';
import { AccessChoiceGrid, SegmentOption, RoutineFlex, RoutineRow, RoutineStack, RoutineText } from '@hackathon/ui';

const labels:Record<ChildAvatarKey,string>={
 star:'Estrela',heart:'Coração',book:'Livro',sports:'Esportes',sleep:'Lua',cat:'Gato',butterfly:'Borboleta',crown:'Coroa',
};
export function ChildAvatarSelector({value,onChange,disabled=false}:{value:ChildAvatarKey;onChange:(value:ChildAvatarKey)=>void;disabled?:boolean}){
 return <RoutineStack gap={6} fullWidth testID="child-avatar-selector">
  <RoutineText bold size={16}>Ícone do perfil</RoutineText>
  <AccessChoiceGrid label="Escolher ícone do perfil" compact={false}>
   {[CHILD_AVATAR_KEYS.slice(0,4),CHILD_AVATAR_KEYS.slice(4)].map((row,index)=><RoutineRow key={index} wrap gap={8}>
    {row.map(key=><RoutineFlex key={key} basis={48}><SegmentOption testID={'child-avatar-'+key} icon={key} iconSize={26} label={labels[key]} display=""
     selected={key===value} disabled={disabled} onPress={()=>onChange(key)}/></RoutineFlex>)}
   </RoutineRow>)}
  </AccessChoiceGrid>
 </RoutineStack>;
}
