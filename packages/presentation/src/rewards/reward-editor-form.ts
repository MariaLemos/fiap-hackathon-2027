import { z } from 'zod';
import { taskIcons,validRewardDecimal,type Reward,type TaskIcon } from '@hackathon/core';

export const rewardIconChoices=['gift',...taskIcons] as const;
export type RewardIconChoice=typeof rewardIconChoices[number];
export const rewardIconLabels:Record<RewardIconChoice,string>={gift:'Presente',star:'Estrela',book:'Livro',tooth:'Cuidado',home:'Casa',sports:'Esporte',sleep:'Descanso',meal:'Alimentação'};
export const rewardEditorSchema=z.object({
 title:z.string().trim().min(1,'Informe o nome.').refine(v=>[...v].length<=120,'Use até 120 caracteres.'),
 description:z.string().trim().refine(v=>[...v].length<=1000,'Use até 1000 caracteres.'),
 cost:z.string().refine(v=>validRewardDecimal(v),'Informe pontos inteiros maiores que zero.'),
 iconChoice:z.enum(rewardIconChoices)
});
export type RewardEditorValues=z.infer<typeof rewardEditorSchema>;
export type RewardEditorDraft={title:string;description:string|null;cost:string;iconKey:TaskIcon|null};
export function rewardEditorValues(reward?:Reward):RewardEditorValues{
 return {title:reward?.title??'',description:reward?.description??'',cost:reward?.cost??'',iconChoice:reward?.iconKey??'gift'};
}
export function toRewardDraft(values:RewardEditorValues):RewardEditorDraft{
 return {title:values.title.trim(),description:values.description.trim()||null,cost:values.cost,iconKey:values.iconChoice==='gift'?null:values.iconChoice};
}
