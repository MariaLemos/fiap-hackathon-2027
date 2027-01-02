'use client';
import { useEffect,useRef,useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessError,Reward } from '@hackathon/core';
import { AccessNotice,Button,Card,Heading,RoutineRow,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { accessErrorMessage } from '../access-views/access-error-message';
import { useFamilyAccess } from '../family-access-provider';
import { hardPointsDenial } from '../completion/points-access-denial';
import { RewardCard } from './reward-card';
import { RewardEditor } from './reward-editor';
import type { RewardEditorDraft } from './reward-editor-form';
import { rewardCatalogKey,useRewardCatalog } from './use-reward-queries';

import type { RewardCreateMemory,RewardCreateScope } from './reward-create-intent';
import { useCreateReward } from './use-create-reward';
export function GuardianRewardCatalog({scope,createMemory,createOperationId}:{scope:RewardCreateScope;createMemory:RewardCreateMemory;createOperationId:()=>string}){
 const client=useQueryClient(),{refresh}=useFamilyAccess();
 const [blocked,setBlocked]=useState(false),[freshAfter,setFreshAfter]=useState(0);
 const query=useRewardCatalog(scope,!blocked);
 const denied=query.isError&&hardPointsDenial(query.error);
 const [editor,setEditor]=useState<{reward?:Reward}>();
 const [archive,setArchive]=useState<Reward>();
 const [pending,setPending]=useState(false),[notice,setNotice]=useState<string>();
 const [unknown,setUnknown]=useState(false),busy=useRef(false),mounted=useRef(false);
 const returnFocus=useRef<{id:string;origin:Element|null}|null>(null),archiveConfirmRef=useRef<{focus?:()=>void}|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{if(denied){createMemory.retireScope(scope);returnFocus.current=null;setFreshAfter(Date.now());setBlocked(true);setEditor(undefined);setArchive(undefined);}},[denied,createMemory,scope]);
 const ready=!blocked&&!denied&&query.isSuccess&&!query.isFetching&&query.dataUpdatedAt>=freshAfter;
 useEffect(()=>{if(ready&&freshAfter>0)setFreshAfter(0);},[ready,freshAfter]);
 const remember=(id:string)=>{if(typeof document!=='undefined')returnFocus.current={id,origin:document.activeElement};};
 useEffect(()=>{if(archive&&ready&&typeof document!=='undefined')archiveConfirmRef.current?.focus?.();},[archive,ready]);
 useEffect(()=>{
  const target=returnFocus.current;
  if(!target||editor||archive||pending||createMemory.get(scope)||!ready||typeof document==='undefined')return;
  const focused=document.activeElement;
  if(focused!==document.body&&focused!==target.origin){returnFocus.current=null;return;}
  returnFocus.current=null;
  const button=document.querySelector<HTMLElement>('[data-testid="'+target.id+'"]');
  if(button&&!button.hasAttribute('disabled')&&button.getAttribute('aria-disabled')!=='true')button.focus();
  else document.querySelector<HTMLElement>('[data-testid="reward-family-catalog-heading"]')?.focus();
 },[editor,archive,pending,ready,createMemory,scope]);
 function open(reward?:Reward){
  if(!ready||busy.current||unknown||createMemory.get(scope))return;remember(reward?'edit-reward-'+reward.id:'new-reward');setNotice(undefined);setArchive(undefined);setEditor({reward});
 }
 const invalidate=()=>client.invalidateQueries({queryKey:rewardCatalogKey(scope),exact:true});
 const creation=useCreateReward({scope,memory:createMemory,createOperationId,ready:ready&&!unknown&&!pending,
  onResult:()=>{setEditor(undefined);setNotice(undefined);},
  onUnknown:()=>setNotice(undefined),
  onDenied:()=>{setFreshAfter(Date.now());setBlocked(true);setEditor(undefined);setArchive(undefined);},
  onConflict:()=>{setEditor(undefined);setNotice('A recompensa mudou ou a solicitação já foi registrada. Confira o catálogo.');},
  onError:error=>setNotice(error==='secure_id_unavailable'?'Não foi possível gerar um identificador seguro. Tente novamente.':accessErrorMessage(error as AccessError)),
  invalidate});
 const creationPending=creation.pending!==undefined;
 const writing=pending||creation.pending?.phase==='submitting';
 async function save(value:RewardEditorDraft){
  if(!editor||!ready||busy.current||unknown||createMemory.get(scope))return;
  const {reward}=editor;
  if(!reward){await creation.invoke(value);return;}
  busy.current=true;setPending(true);setNotice(undefined);
  try{
   const result=await scope.port.saveReward({familyId:scope.familyId,rewardId:reward.id,expectedVersion:reward.version,
    title:value.title,description:value.description,iconKey:value.iconKey,cost:value.cost});
   if(result.ok){if(mounted.current)setEditor(undefined);await invalidate();return;}
   if(!mounted.current)return;
   if(result.error==='forbidden'||result.error==='unauthorized'||result.error==='invalid_state'){setFreshAfter(Date.now());setBlocked(true);setEditor(undefined);setArchive(undefined);if(result.error==='invalid_state')setUnknown(true);return;}
   if(result.error==='conflict'){setEditor(undefined);setNotice('A recompensa mudou. Abra a versão atual novamente.');await invalidate();}
   else if(result.error==='unavailable'){
    setUnknown(true);setNotice('Não foi possível confirmar o salvamento. Confira o catálogo antes de criar outra recompensa.');
   }else setNotice(accessErrorMessage(result.error));
  }catch{if(mounted.current){setUnknown(true);setNotice('Confira o catálogo antes de tentar salvar novamente.');}}
  finally{busy.current=false;if(mounted.current)setPending(false);}
 }
 async function archiveConfirmed(){
  if(!archive||!ready||busy.current||unknown||createMemory.get(scope))return;
  busy.current=true;setPending(true);setNotice(undefined);
  try{
   const result=await scope.port.archiveReward({familyId:scope.familyId,rewardId:archive.id,expectedVersion:archive.version});
   if(result.ok){if(mounted.current)setArchive(undefined);await invalidate();return;}
   if(!mounted.current)return;
   if(result.error==='forbidden'||result.error==='unauthorized'||result.error==='invalid_state'){setFreshAfter(Date.now());setBlocked(true);setEditor(undefined);setArchive(undefined);if(result.error==='invalid_state')setUnknown(true);return;}
   if(result.error==='conflict'){setArchive(undefined);setNotice('A recompensa mudou. Confira a versão atual.');await invalidate();}
   else if(result.error==='unavailable'){setUnknown(true);setNotice('Confira se a recompensa foi arquivada antes de repetir.');}
   else setNotice(accessErrorMessage(result.error));
  }catch{if(mounted.current){setUnknown(true);setNotice('Confira o catálogo antes de repetir.');}}
  finally{busy.current=false;if(mounted.current)setPending(false);}
 }
 async function checkCatalog(){
  const result=await query.refetch();
  if(result.isSuccess&&mounted.current){setUnknown(false);setEditor(undefined);setArchive(undefined);setNotice('Catálogo atualizado. Confira se a alteração aparece na lista.');}
 }
 if(blocked||denied)return <RoutineStack gap={8}><AccessNotice kind="error">Não foi possível confirmar o acesso ao catálogo.</AccessNotice>
   <Button variant="secondary" onPress={()=>{void refresh().then(()=>{client.removeQueries({queryKey:rewardCatalogKey(scope),exact:true});if(mounted.current){setEditor(undefined);setArchive(undefined);setBlocked(false);}});}}>Tentar acesso novamente</Button></RoutineStack>;
 if(freshAfter>0&&!ready)return query.isError?<RoutineStack gap={8}><AccessNotice kind="error">Não foi possível verificar o catálogo.</AccessNotice><Button variant="secondary" disabled={query.isFetching} onPress={()=>{void(query.isFetchNextPageError?query.fetchNextPage():query.refetch());}}>Tentar novamente</Button></RoutineStack>:<AccessNotice kind="info">Verificando novamente o catálogo.</AccessNotice>;
 const offers=query.data?.pages.flatMap(page=>page.rewards)??[];
 return <RoutineStack gap={12}>
  <RoutineRow gap={8} wrap><Heading level={2} size={22} testID="reward-family-catalog-heading" programmaticFocus>Catálogo da família</Heading>
   <Button variant="secondary" icon="plus" testID="new-reward" disabled={!ready||pending||unknown||creationPending} onPress={()=>open()}>Nova recompensa</Button>
  </RoutineRow>
  {notice&&<AccessNotice kind={unknown||notice.startsWith('Catálogo atualizado')?'info':'error'}>{notice}</AccessNotice>}
  {unknown&&<Button variant="secondary" disabled={query.isFetching} onPress={()=>{void checkCatalog();}}>Verificar catálogo</Button>}
  {creation.pending&&<Card gap={8} testID="reward-create-pending">
   <Heading size={18} level={3}>Criação de recompensa pendente</Heading>
   <RoutineText>{creation.pending.input.title}</RoutineText>
   <AccessNotice kind="info">{creation.pending.phase==='submitting'?'Confirmando salvamento…':'Não foi possível confirmar o resultado. A mesma solicitação será reutilizada, sem duplicar a recompensa.'}</AccessNotice>
   {creation.pending.phase==='unknown'&&<Button variant="secondary" disabled={!ready||writing} onPress={()=>{void creation.invoke();}}>Confirmar salvamento novamente</Button>}
  </Card>}
  {query.isError?<><AccessNotice kind="error">Não foi possível consultar as recompensas.</AccessNotice>
   <Button variant="secondary" disabled={query.isFetching} onPress={()=>{void(query.isFetchNextPageError?query.fetchNextPage():query.refetch());}}>Tentar novamente</Button></>:
   query.isPending?<AccessNotice kind="info">Consultando recompensas…</AccessNotice>:<>
    {editor&&!creationPending&&<RewardEditor key={editor.reward?editor.reward.id+':'+editor.reward.version:'new'} reward={editor.reward} pending={!ready||pending||unknown}
      onSave={value=>{void save(value);}} onCancel={()=>setEditor(undefined)}/>}
    {archive&&<Card gap={12} testID="confirm-archive-reward">
      <Heading size={18} level={3}>Arquivar recompensa?</Heading>
      <RoutineText>{archive.title} não ficará disponível para novos resgates. O histórico será mantido.</RoutineText>
      <RoutineRow wrap gap={8}>
       <Button variant="primary" flex disabled={!ready||pending||unknown||creationPending} testID="confirm-reward-archive-submit" focusRef={instance=>{archiveConfirmRef.current=instance as {focus?:()=>void}|null;}} onPress={()=>{void archiveConfirmed();}}>Arquivar</Button>
       <Button variant="secondary" flex disabled={!ready||pending||unknown||creationPending} onPress={()=>setArchive(undefined)}>Cancelar</Button>
      </RoutineRow>
     </Card>}
    {offers.length===0?<RoutineText color={brand.muted}>Nenhuma recompensa cadastrada.</RoutineText>:
      offers.map(reward=><RewardCard key={reward.id} reward={reward} actions={<RoutineRow wrap gap={8}>
       <Button variant="secondary" flex label={'Editar '+reward.title} testID={'edit-reward-'+reward.id} disabled={!ready||pending||unknown||creationPending} onPress={()=>open(reward)}>Editar</Button>
       <Button variant="secondary" flex label={'Arquivar '+reward.title} testID={'archive-reward-'+reward.id} disabled={!ready||pending||unknown||creationPending}
        onPress={()=>{remember('archive-reward-'+reward.id);setEditor(undefined);setNotice(undefined);setArchive(reward);}}>Arquivar</Button>
      </RoutineRow>}/>)}
    {query.hasNextPage&&<Button variant="secondary" disabled={query.isFetching} onPress={()=>{void query.fetchNextPage();}}>Ver mais recompensas</Button>}
   </>}
 </RoutineStack>;
}
