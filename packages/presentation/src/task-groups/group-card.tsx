import type { GroupChoice } from '@hackathon/core';
import { RoutineAction,RoutineBox,RoutineRow,RoutineStack,RoutineText,brand,routineTone } from '@hackathon/ui';
import { ItemMeta } from './item-meta';
const periods={morning:'Manhã',afternoon:'Tarde',evening:'Noite'};
export function GroupCard({group,busy,onChoose,onReorder,onOpen}:{group:GroupChoice;busy:boolean;onChoose:(itemId:string)=>void;onReorder:(ordered:string[])=>void;onOpen:(occurrenceId:string)=>void}){
 const selected=group.items.find(item=>item.id===group.selectedItemId);
 // Server remains authoritative on concurrent choices. An already-started
 // occurrence is never presented as a fresh alternative.
 const canChoose=!selected||selected.status==='pending';
 const pendingItems=group.items.filter(item=>item.status==='pending');
 const move=(itemId:string,delta:number)=>{const order=pendingItems.map(item=>item.id),index=order.indexOf(itemId);const to=index+delta;if(index<0||to<0||to>=order.length)return;[order[index],order[to]]=[order[to],order[index]];onReorder(order);};
 return <RoutineBox padding={16} testID={'choice-group-'+group.id}>
  <RoutineStack gap={4}><RoutineText size={14} bold color={brand.primary}>{group.mode==='choose_one'?'Escolha uma':'Escolha a ordem'} · {group.scheduledTime??(group.dayPeriod?periods[group.dayPeriod]:'')}</RoutineText>
   <RoutineText heading bold size={20}>{group.title}</RoutineText>
   <RoutineText size={14} color={brand.muted}>{group.mode==='choose_one'?(selected?.status==='cancelled'?'Sua escolha foi cancelada.':group.items.some(item=>item.status==='cancelled')?'Você pode escolher uma das atividades disponíveis.':'Você pode fazer uma destas três atividades.'):'Use as setas para organizar as atividades que ainda não começaram.'}</RoutineText>
  </RoutineStack>
  {group.items.map(item=><RoutineBox key={item.id} fill={item.id===selected?.id?routineTone.mint:routineTone.lavender} outlined={false} padding={12}>
   <ItemMeta item={item} position={group.mode==='reorder'&&item.status!=='cancelled'?item.position:undefined}/>
   {group.mode==='choose_one'?(item.id===selected?.id?<RoutineText bold size={14} color={brand.primary}>Sua escolha</RoutineText>:
    item.status!=='cancelled'&&<RoutineAction kind="soft" label={'Escolher '+item.title} display="Escolher" disabled={busy||!canChoose} onPress={()=>onChoose(item.id)}/>):
    item.status!=='cancelled'&&<RoutineRow gap={8} wrap>
     <RoutineAction kind="outline" flex label={'Subir '+item.title} display="Subir" disabled={busy||pendingItems.findIndex(p=>p.id===item.id)<=0} onPress={()=>move(item.id,-1)}/>
     <RoutineAction kind="outline" flex label={'Descer '+item.title} display="Descer" disabled={busy||item.status!=='pending'||pendingItems.findIndex(p=>p.id===item.id)>=pendingItems.length-1} onPress={()=>move(item.id,1)}/>
    </RoutineRow>}
   {item.occurrenceId&&item.status!=='cancelled'&&<RoutineAction kind="primary" label={(item.status==='pending'?'Abrir atividade':item.status==='in_progress'?'Continuar atividade':'Ver atividade')+' '+item.title}
    display={item.status==='pending'?'Abrir atividade':item.status==='in_progress'?'Continuar atividade':'Ver atividade'} disabled={busy} onPress={()=>{if(item.occurrenceId)onOpen(item.occurrenceId);}}/>}
  </RoutineBox>)}
 </RoutineBox>;
}
