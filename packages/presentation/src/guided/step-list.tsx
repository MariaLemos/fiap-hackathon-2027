'use client';
import { currentGuidedStep,type GuidedTask } from '@hackathon/core';
import { brand,routineTone,RoutineText,RoutineBox,RoutineStack,RoutineIconTile,GuidedStepRow } from '@hackathon/ui';
export function StepList({task}:{task:GuidedTask}){
 const current=currentGuidedStep(task);
 return task.steps.length>0?<RoutineBox padding={16} testID="guided-step-list"><RoutineText size={20} bold heading testID="guided-step-list-heading">Etapas da atividade</RoutineText>
  <RoutineStack gap={0}>{task.steps.map((step,index)=><GuidedStepRow key={step.id} testID={'guided-step-row-'+step.position} first={index===0} last={index===task.steps.length-1}
   icon={<RoutineIconTile testID={'guided-step-icon-'+step.position} name={step.done?'check':step.id===current?.id?task.iconKey:'star'} fill={step.done?routineTone.mint:step.id===current?.id?brand.iconLavender:routineTone.lavender} color={brand.primary}/>}>
   <RoutineText bold testID={'guided-step-title-'+step.position}>{step.position}. {step.instruction}</RoutineText><RoutineText size={14} color={brand.muted} testID={'guided-step-status-'+step.position}>{step.done?'Feita':step.id===current?.id?'Etapa atual':'A seguir'}</RoutineText>
  </GuidedStepRow>)}</RoutineStack>
 </RoutineBox>:null;
}
