import type { OccurrenceSummary } from '@hackathon/core';
export const periods={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
export const status={pending:'Pendente',in_progress:'Em andamento',awaiting_approval:'Aguardando confirmação',completed:'Concluída',returned:'Nova tentativa',cancelled:'Cancelada'};
export const categories={routine:'Rotina',school:'Escola',wellbeing:'Bem-estar',home:'Casa',other:'Outras'};
const months=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function dateParts(date:string){const [year,month,day]=date.split('-');return {year,month:months[Number(month)-1],day:Number(day)};}
export function routineDateLabel(date:string){const p=dateParts(date);return p.day+' '+p.month+' '+p.year;}
export function weekRange(start:string,end:string){
 const a=dateParts(start),b=dateParts(end);
 return {range:a.day+' '+a.month+' – '+b.day+' '+b.month,year:a.year===b.year?a.year:a.year+' – '+b.year};
}
export function taskAction(task:OccurrenceSummary){return task.status==='pending'?'Abrir atividade':task.status==='in_progress'?'Continuar atividade':'Ver atividade';}
