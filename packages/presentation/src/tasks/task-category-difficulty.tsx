'use client';
import { useState,useRef,useEffect } from 'react';
import { taskCategories,type TaskCategory,type TaskIcon } from '@hackathon/core';
import { DisclosureField,RoutineText,RoutineRow,RoutineFlex,RoutineStack } from '@hackathon/ui';
import { Choice } from './choice';
import { categoryLabels } from './task-labels';
import { difficultyValues,difficultyLabels } from './task-authoring-options';
export function TaskCategoryDifficulty({category,icon,points,pending,onCategory,onPoints}:{category:TaskCategory;icon:TaskIcon;points:string;pending:boolean;onCategory:(value:TaskCategory)=>void;onPoints:(value:string)=>void}){
 const selected=difficultyValues.find(value=>value===points),[open,setOpen]=useState<'category'|'difficulty'>();
 const categoryRef=useRef<{focus?:()=>void}|null>(null),difficultyRef=useRef<{focus?:()=>void}|null>(null),returnFocus=useRef<'category'|'difficulty'|undefined>(undefined);
 useEffect(()=>{if(!open&&returnFocus.current){const target=returnFocus.current==='category'?categoryRef:difficultyRef;returnFocus.current=undefined;target.current?.focus?.();}},[open]);
 const close=(target:'category'|'difficulty')=>{returnFocus.current=target;setOpen(undefined);};
 const difficulty=selected===undefined?'Personalizada':difficultyLabels[selected].split(' · ')[0];
 return <RoutineStack gap={8}>
  <RoutineRow gap={10}><RoutineFlex><RoutineText bold>Categoria</RoutineText>
   <DisclosureField label={'Categoria: '+categoryLabels[category]} value={categoryLabels[category]} icon={icon} expanded={open==='category'} testID="task-category-selector" disabled={pending} focusRef={node=>{categoryRef.current=node as typeof categoryRef.current;}} onPress={()=>setOpen(value=>value==='category'?undefined:'category')}/>
  </RoutineFlex><RoutineFlex><RoutineText bold>Dificuldade</RoutineText>
   <DisclosureField label={'Dificuldade: '+difficulty+' '+points+' pontos'} value={difficulty} detail={points+' pontos'} expanded={open==='difficulty'} testID="task-difficulty-selector" disabled={pending} focusRef={node=>{difficultyRef.current=node as typeof difficultyRef.current;}} onPress={()=>setOpen(value=>value==='difficulty'?undefined:'difficulty')}/>
  </RoutineFlex></RoutineRow>
  {open==='category'&&<Choice compact label="Escolha a categoria" values={taskCategories} selected={category} labels={categoryLabels} pending={pending} onChange={value=>{onCategory(value);close('category');}}/>}
  {open==='difficulty'&&<><Choice compact label="Escolha a dificuldade" values={difficultyValues} selected={selected} labels={difficultyLabels} pending={pending} onChange={value=>{onPoints(value);close('difficulty');}}/><RoutineText size={13}>Os pontos só são concedidos quando a conclusão é confirmada.</RoutineText></>}
  {selected===undefined&&<RoutineText size={13}>Pontos atuais: {points}. Serão mantidos se você não escolher outra dificuldade.</RoutineText>}
 </RoutineStack>;
}
