import { z } from 'zod';
import { taskCategories,taskConfirmations,taskIcons,taskPeriods,taskRecurrences,taskGroupModes,validLocalDate,type TaskGroupPort,type TaskGroupDefinition,type TaskGroupDraft,type TaskGroupTemplate,type TaskGroupTemplateDraft,type FamilySummary } from '@hackathon/core';
export const groupModeLabels={choose_one:'Escolher uma entre três',reorder:'Escolher a ordem'};
export const groupRecurrenceLabels={once:'Uma vez',daily:'Todos os dias',weekly:'Dias da semana'};
export const groupPeriodLabels={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
export const categoryLabels={routine:'Rotina',school:'Escola',wellbeing:'Bem-estar',home:'Casa',other:'Outras'};
export const iconLabels={star:'Estrela',book:'Livro',tooth:'Higiene',home:'Casa',sports:'Esportes',sleep:'Descanso',meal:'Refeição'};
export const confirmationLabels={self:'Autoconfirmação',guardian:'Confirmação do responsável'};
export const weekdays=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
const positive=z.string().refine(v=>v===''||/^\d+$/.test(v)&&Number(v)>0&&Number(v)<=2147483647,'Use minutos inteiros positivos ou deixe vazio.');
const title=z.string().trim().min(1,'Informe o título.').refine(v=>[...v].length<=120,'Use até 120 caracteres.');
export const groupSchema=z.object({
 title,mode:z.enum(taskGroupModes),recurrence:z.enum(taskRecurrences),
 startsOn:z.string().refine(validLocalDate,'Informe uma data válida AAAA-MM-DD.'),endsOn:z.string(),
 schedule:z.enum(['period','time']),scheduledTime:z.string(),dayPeriod:z.enum(taskPeriods),
 weekdays:z.array(z.number()),childIds:z.array(z.string()).min(1,'Selecione ao menos uma criança.').max(100),
 itemTaskIds:z.array(z.string()).max(50),
}).superRefine((v,ctx)=>{
 if(v.mode==='choose_one'?v.itemTaskIds.length!==3:v.itemTaskIds.length<2)ctx.addIssue({code:'custom',path:['itemTaskIds'],message:v.mode==='choose_one'?'Selecione exatamente três atividades.':'Selecione ao menos duas atividades.'});
 if(v.recurrence==='weekly'&&!v.weekdays.length)ctx.addIssue({code:'custom',path:['weekdays'],message:'Selecione os dias da semana.'});
 if(v.recurrence!=='once'&&v.endsOn&&(!validLocalDate(v.endsOn)||v.endsOn<v.startsOn))ctx.addIssue({code:'custom',path:['endsOn'],message:'Informe uma data final válida, igual ou posterior à inicial.'});
 if(v.schedule==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.scheduledTime))ctx.addIssue({code:'custom',path:['scheduledTime'],message:'Use o horário HH:MM.'});
});
export type GroupValues=z.infer<typeof groupSchema>;
export const templateSchema=z.object({
 title,description:z.string().trim().refine(v=>[...v].length<=1000,'Use até 1000 caracteres.'),category:z.enum(taskCategories),iconKey:z.enum(taskIcons),
 durationMinutes:positive,points:z.string().refine(v=>/^\d+$/.test(v)&&Number(v)<=2147483647,'Informe pontos inteiros, zero ou mais.'),
 confirmationMode:z.enum(taskConfirmations),steps:z.array(z.object({
 instruction:z.string().trim().min(1,'Informe a instrução.').refine(v=>[...v].length<=500,'Use até 500 caracteres.'),durationMinutes:positive,
 })).max(50),
});
export type TemplateValues=z.infer<typeof templateSchema>;
function today(timezone:string){
 try{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const get=(key:string)=>parts.find(p=>p.type===key)?.value??'';const date=get('year')+'-'+get('month')+'-'+get('day');return validLocalDate(date)?date:'';}catch{return '';}
}
export function groupValues(family:FamilySummary,group?:TaskGroupDefinition):GroupValues{
 return {title:group?.title??'',mode:group?.mode??'choose_one',recurrence:group?.recurrence??'once',startsOn:group?.startsOn??today(family.timezone),endsOn:group?.endsOn??'',
 schedule:group?.scheduledTime?'time':'period',scheduledTime:group?.scheduledTime??'',dayPeriod:group?.dayPeriod??'morning',weekdays:group?.weekdays??[],
 childIds:group?.childIds??[],itemTaskIds:group?.itemTaskIds??[]};
}
export function toGroup(v:GroupValues):TaskGroupDraft{
 return {title:v.title.trim(),mode:v.mode,recurrence:v.recurrence,startsOn:v.startsOn,endsOn:v.recurrence==='once'?null:v.endsOn||null,
 weekdays:v.recurrence==='weekly'?[...v.weekdays].sort((a,b)=>a-b):null,
 scheduledTime:v.schedule==='time'?v.scheduledTime:null,dayPeriod:v.schedule==='period'?v.dayPeriod:null,childIds:v.childIds,itemTaskIds:v.itemTaskIds};
}
export function templateValues(template?:TaskGroupTemplate):TemplateValues{
 return {title:template?.title??'',description:template?.description??'',category:template?.category??'routine',iconKey:template?.iconKey??'star',
 durationMinutes:template?.durationMinutes?.toString()??'',points:template?.points?.toString()??'0',confirmationMode:template?.confirmationMode??'guardian',
 steps:template?.steps.map(step=>({instruction:step.instruction,durationMinutes:step.durationMinutes?.toString()??''}))??[]};
}
export function toTemplate(v:TemplateValues):TaskGroupTemplateDraft{
 return {title:v.title.trim(),description:v.description.trim()||null,category:v.category,iconKey:v.iconKey,durationMinutes:v.durationMinutes?Number(v.durationMinutes):null,
 points:Number(v.points),confirmationMode:v.confirmationMode,steps:v.steps.map(step=>({instruction:step.instruction.trim(),durationMinutes:step.durationMinutes?Number(step.durationMinutes):null}))};
}

/** Single ephemeral unsaved editor; no entity snapshot or storage persistence. */
export type GroupEditorMemory={ownerPort:TaskGroupPort;epoch:number;profileId:string;familyId:string;itemId:string|null}&({kind:'group';values:GroupValues}|{kind:'template';values:TemplateValues});
export const copyGroupValues=(v:GroupValues):GroupValues=>({...v,weekdays:[...v.weekdays],childIds:[...v.childIds],itemTaskIds:[...v.itemTaskIds]});
export const copyTemplateValues=(v:TemplateValues):TemplateValues=>({...v,steps:v.steps.map(step=>({...step}))});
