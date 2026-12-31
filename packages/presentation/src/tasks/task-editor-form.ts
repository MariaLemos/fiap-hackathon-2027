import { z } from 'zod';
import { taskCategories,taskIcons,taskRecurrences,taskPeriods,taskConfirmations,validLocalDate,type TaskDraft,type TaskDefinition,type FamilySummary } from '@hackathon/core';
const optionalInteger=z.string().refine(v=>v===''||/^\d+$/.test(v)&&Number(v)>0&&Number(v)<=2147483647,'Use minutos inteiros positivos ou deixe vazio.');
export const schema=z.object({
 title:z.string().trim().min(1,'Informe o título.').refine(v=>[...v].length<=120,'Use até 120 caracteres.'),
 description:z.string().trim().refine(v=>[...v].length<=1000,'Use até 1000 caracteres.'),category:z.enum(taskCategories),iconKey:z.enum(taskIcons),
 durationMinutes:optionalInteger,points:z.string().refine(v=>/^\d+$/.test(v)&&Number(v)<=2147483647,'Informe pontos inteiros, zero ou mais.'),
 confirmationMode:z.enum(taskConfirmations),recurrence:z.enum(taskRecurrences),
 startsOn:z.string().refine(validLocalDate,'Informe uma data válida AAAA-MM-DD.'),
 endsOn:z.string(),
 weekdays:z.array(z.number().int().min(1).max(7)),
 schedule:z.enum(['period','time']),scheduledTime:z.string(),dayPeriod:z.enum(taskPeriods),
 childIds:z.array(z.string()).min(1,'Selecione ao menos uma criança.'),
 steps:z.array(z.object({instruction:z.string().trim().min(1,'Informe a instrução.').refine(v=>[...v].length<=500,'Use até 500 caracteres.'),durationMinutes:optionalInteger})).max(50),
}).superRefine((v,ctx)=>{
 if(v.recurrence==='weekly'&&v.weekdays.length===0)ctx.addIssue({code:'custom',path:['weekdays'],message:'Selecione os dias da semana.'});
 if(v.recurrence!=='once'&&v.endsOn){
  if(!validLocalDate(v.endsOn))ctx.addIssue({code:'custom',path:['endsOn'],message:'Informe uma data válida AAAA-MM-DD.'});
  else if(v.endsOn<v.startsOn)ctx.addIssue({code:'custom',path:['endsOn'],message:'A data final não pode ser anterior à inicial.'});
 }
 if(v.schedule==='time'&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.scheduledTime))ctx.addIssue({code:'custom',path:['scheduledTime'],message:'Use o horário HH:MM.'});
});
export type FormValues=z.infer<typeof schema>;
/** One ephemeral unsaved editor, scoped to independently verified identity + family. */
export type TaskEditorMemory={epoch:number;profileId:string;familyId:string;taskId:string|null;values:FormValues;returnToWeek?:boolean};
export function copyValues(v:FormValues):FormValues {return {...v,weekdays:[...v.weekdays],childIds:[...v.childIds],steps:v.steps.map(s=>({...s}))};}
export function todayInFamily(timezone:string) {
 // PostgreSQL accepts timezone names independently of the device ICU database.
 // Never substitute the device's own date if this family timezone cannot be formatted.
 try{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const get=(key:string)=>parts.find(p=>p.type===key)?.value??'';
  const date=get('year')+'-'+get('month')+'-'+get('day');
  return validLocalDate(date)?date:'';
 }catch{return '';}
}
export function valuesFor(task:TaskDefinition|undefined,family:FamilySummary):FormValues {
 return {title:task?.title??'',description:task?.description??'',category:task?.category??'routine',iconKey:task?.iconKey??'star',
 durationMinutes:task?.durationMinutes?.toString()??'',points:task?.points?.toString()??'2',confirmationMode:task?.confirmationMode??'guardian',
 recurrence:task?.recurrence??'once',startsOn:task?.startsOn??todayInFamily(family.timezone),endsOn:task?.endsOn??'',weekdays:task?.weekdays??[],
 schedule:task?.scheduledTime?'time':'period',scheduledTime:task?.scheduledTime??'',dayPeriod:task?.dayPeriod??'morning',
 childIds:task?.childIds??[],steps:(task?.steps??[]).map(s=>({instruction:s.instruction,durationMinutes:s.durationMinutes?.toString()??''}))};
}
/** Launch the existing editor directly from a verified weekly family scope. */
export function newTaskMemory(epoch:number,profileId:string,family:FamilySummary,childId?:string):TaskEditorMemory {
 const values=valuesFor(undefined,family);
 if(childId&&family.children.some(child=>child.id===childId))values.childIds=[childId];
 return {epoch,profileId,familyId:family.id,taskId:null,values,returnToWeek:true};
}
export function toDraft(v:FormValues):TaskDraft {
 return {title:v.title.trim(),description:v.description.trim()||null,category:v.category,iconKey:v.iconKey,
 durationMinutes:v.durationMinutes?Number(v.durationMinutes):null,points:Number(v.points),confirmationMode:v.confirmationMode,
 recurrence:v.recurrence,startsOn:v.startsOn,endsOn:v.recurrence==='once'?null:v.endsOn||null,
 weekdays:v.recurrence==='weekly'?[...v.weekdays].sort((a,b)=>a-b):null,
 scheduledTime:v.schedule==='time'?v.scheduledTime:null,dayPeriod:v.schedule==='period'?v.dayPeriod:null,
 childIds:v.childIds,steps:v.steps.map(s=>({instruction:s.instruction.trim(),durationMinutes:s.durationMinutes?Number(s.durationMinutes):null}))};
}
