import type { TaskCategory,TaskIcon } from '@hackathon/core';
export const categoryIcon:Record<TaskCategory,TaskIcon>={routine:'star',school:'book',wellbeing:'tooth',home:'home',other:'star'};
export const difficultyValues=['0','2','5','10'] as const;
export const difficultyLabels={'0':'Sem pontos · 0','2':'Simples · 2','5':'Intermediária · 5','10':'Complexa · 10'};
/** RHF may represent nested array errors as an array or a numeric-keyed object. */
export function valuesFirstStepError(errors:unknown):{index:number;field:'instruction'|'durationMinutes'}|undefined{
 if(!errors||typeof errors!=='object')return;
 for(const [key,error] of Object.entries(errors)){
  if(!/^\d+$/.test(key)||!error||typeof error!=='object')continue;
  if('instruction' in error)return {index:Number(key),field:'instruction'};
  if('durationMinutes' in error)return {index:Number(key),field:'durationMinutes'};
 }
}
