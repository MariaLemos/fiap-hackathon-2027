'use client';
import { useEffect,useRef,useState } from 'react';
import { Button,Card,Heading,RoutineText,RoutineStack,RoutineRow,RoutineFlex,SegmentOption,brand } from '@hackathon/ui';
import { routineDateLabel } from '../routine/routine-format';
import { batchLimit,useBatchApproval,type BatchItem } from './use-batch-approval';
import { BatchApprovalResults } from './batch-approval-results';
export function GuardianBatchApproval(props:{items:BatchItem[];familyId:string;profileId:string;weekStart:string}){
 const [open,setOpen]=useState(false),[confirm,setConfirm]=useState(false);
 const batch=useBatchApproval(props);
 const pendingFocus=useRef<{origin:Element;target:string}|null>(null),progressOrigin=useRef<Element|null>(null);
 const requestFocus=(from:string,target:string)=>{
  if(typeof document==='undefined')return;
  const origin=document.activeElement;
  if(origin?.getAttribute('data-testid')===from)pendingFocus.current={origin,target};
 };
 useEffect(()=>{
  if(typeof document==='undefined')return;
  const pending=pendingFocus.current;
  if(pending){
   const active=document.activeElement;
   if(active!==pending.origin&&active!==document.body){pendingFocus.current=null;return;}
   let target=document.querySelector<HTMLElement>('[data-testid="'+pending.target+'"]');
   if((!target||target.hasAttribute('disabled'))&&pending.target==='batch-select-all')
    target=document.querySelector<HTMLElement>('[data-testid="batch-panel-heading"]');
   if((!target||target.hasAttribute('disabled'))&&pending.target==='batch-review')
    target=document.querySelector<HTMLElement>('[data-testid="batch-panel-heading"]');
   // A fast response can finish before the processing heading ever mounts.
   if(!target&&pending.target==='batch-progress-heading'&&!batch.busy&&batch.results.length)
    target=document.querySelector<HTMLElement>('[data-testid="batch-results-heading"]');
   if(target&&!target.hasAttribute('disabled')){
    pendingFocus.current=null;target.focus();
    if(pending.target==='batch-progress-heading'&&batch.busy)progressOrigin.current=target;
   }
  }
  const origin=progressOrigin.current;
  if(origin&&!batch.busy){
   progressOrigin.current=null;
   if(document.activeElement===origin||document.activeElement===document.body)
    document.querySelector<HTMLElement>('[data-testid="batch-results-heading"]')?.focus();
  }
 },[open,confirm,batch.busy,batch.results.length,batch.visible.length,batch.chosen.length]);
 if(!batch.visible.length&&!batch.results.length&&!batch.busy)return null;
 return <Card gap={10} testID="guardian-batch-approval">
  <Heading level={2} size={18} programmaticFocus testID="batch-panel-heading">Aprovação em lote</Heading>
  {!open?<Button variant="secondary" expanded={false} testID="batch-open" onPress={()=>{requestFocus('batch-open','batch-select-all');setOpen(true);}}>{batch.visible.length?'Selecionar atividades ('+batch.visible.length+')':'Ver resultados das aprovações'}</Button>:<>
   <RoutineText size={14} color={brand.muted}>Selecione até {batchLimit} atividades aguardando confirmação. Uma falha não impede as demais.</RoutineText>
   <RoutineText bold testID="batch-selection-count">{batch.chosen.length} selecionadas</RoutineText>
   {!confirm&&!batch.busy&&<RoutineStack gap={6}>
    <Button variant="secondary" testID="batch-select-all" disabled={!batch.visible.some(item=>!batch.blocked.has(batch.key(item)))} onPress={batch.selectFirst}>Selecionar até {batchLimit}</Button>
    {batch.chosen.length>0&&<Button variant="link" onPress={batch.clear}>Limpar seleção</Button>}
    {batch.visible.map(item=>{const selected=batch.chosen.some(x=>batch.key(x)===batch.key(item));return <RoutineRow key={batch.key(item)} gap={8} wrap>
     <RoutineFlex basis={120}><RoutineStack gap={2} fullWidth>
      <RoutineText bold>{item.task.title}</RoutineText>
      <RoutineText size={14} color={brand.muted}>{item.childName} · {routineDateLabel(item.task.scheduledDate)}</RoutineText>
     </RoutineStack></RoutineFlex>
     <SegmentOption appearance="outlined" selected={selected} label={(selected?'Remover ':'Selecionar ')+item.task.title+' de '+item.childName}
      display={selected?'Remover':'Selecionar'} testID={'batch-select-'+item.task.id} disabled={batch.blocked.has(batch.key(item))||!selected&&batch.chosen.length>=batchLimit}
      onPress={()=>batch.toggle(item)}/>
    </RoutineRow>;})}
    <Button variant="primary" testID="batch-review" disabled={!batch.chosen.length} onPress={()=>{requestFocus('batch-review','batch-confirm');setConfirm(true);}}>Revisar aprovação</Button>
   </RoutineStack>}
   {confirm&&!batch.busy&&<RoutineStack gap={8}>
    <Heading level={3} size={16}>Confirmar {batch.chosen.length} atividades?</Heading>
    <RoutineText size={14}>Os pontos previstos de cada aprovação válida serão creditados uma única vez.</RoutineText>
    {batch.chosen.map(item=><RoutineText key={batch.key(item)} size={14}>{item.task.title} · {item.childName} · {routineDateLabel(item.task.scheduledDate)}</RoutineText>)}
    <Button variant="primary" testID="batch-confirm" disabled={!batch.chosen.length} onPress={()=>{requestFocus('batch-confirm','batch-progress-heading');setConfirm(false);void batch.execute();}}>Confirmar aprovações</Button>
    <Button variant="secondary" testID="batch-back" onPress={()=>{requestFocus('batch-back','batch-review');setConfirm(false);}}>Voltar à seleção</Button>
   </RoutineStack>}
   {batch.busy&&<RoutineStack gap={2}><Heading level={3} size={16} programmaticFocus testID="batch-progress-heading">{batch.progress?.mode==='verify'?'Consultando resultados…':'Processando confirmações…'}</Heading>{batch.progress&&<RoutineText testID="batch-progress">{batch.progress.processed} de {batch.progress.total} {batch.progress.mode==='verify'?'consultadas':'processadas'}</RoutineText>}</RoutineStack>}
   <BatchApprovalResults results={batch.results} busy={batch.busy} onVerify={()=>{requestFocus('batch-verify','batch-progress-heading');void batch.verifyUnknown();}}/>
   {!batch.busy&&!confirm&&<Button variant="link" expanded={true} testID="batch-close" onPress={()=>{requestFocus('batch-close','batch-open');batch.clear();setOpen(false);}}>Fechar aprovação em lote</Button>}
  </>}
 </Card>;
}
