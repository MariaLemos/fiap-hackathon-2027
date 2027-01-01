'use client';
import { AccessNotice,Button,Heading,RoutineText,RoutineStack,brand } from '@hackathon/ui';
import { accessErrorMessage } from '../family-access-views';
import type { BatchResult } from './use-batch-approval';
const labels={confirmed:'Confirmada',failed:'Não confirmada',changed:'Situação alterada; revise a atividade',unknown:'Resultado não confirmado; consulte novamente','unavailable-access':'Acesso indisponível'} as const;
export function BatchApprovalResults({results,busy,onVerify}:{results:BatchResult[];busy:boolean;onVerify:()=>void}){
 if(!results.length)return null;
 const count=results.filter(r=>r.outcome==='confirmed').length;
 return <RoutineStack gap={8} testID="batch-approval-results">
  <Heading level={3} size={16} programmaticFocus testID="batch-results-heading">Resultados das aprovações</Heading>
  <AccessNotice kind="info">{count} de {results.length} confirmações verificadas.</AccessNotice>
  {results.map(r=><RoutineStack key={r.item.task.id+':'+r.item.task.attemptId} gap={2} testID={'batch-result-'+r.item.task.id}>
   <RoutineText size={14} bold>{r.outcome==='unavailable-access'?'Atividade indisponível':r.item.task.title+' · '+r.item.childName}</RoutineText>
   <RoutineText size={14} color={brand.muted}>{labels[r.outcome]}{r.outcome==='failed'&&r.error?' · '+(r.error==='unavailable'?'Ainda aguardando; selecione novamente se desejar.':accessErrorMessage(r.error)):''}</RoutineText>
  </RoutineStack>)}
  {results.some(r=>r.outcome==='unknown')&&<Button variant="secondary" testID="batch-verify" disabled={busy} onPress={onVerify}>Consultar resultados pendentes</Button>}
 </RoutineStack>;
}
