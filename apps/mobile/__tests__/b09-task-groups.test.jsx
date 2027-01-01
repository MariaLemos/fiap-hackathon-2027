import React from 'react';
import {Text,Pressable} from 'react-native';
import {render,screen,fireEvent,waitFor,within,act} from '@testing-library/react-native';
import {useQueryClient} from '@tanstack/react-query';
import {UIProvider} from '@hackathon/ui';
import {FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,TaskGroupsScreen,ChildChoicesSection,ChildScreen,useFamilyAccess} from '@hackathon/presentation';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const children=[{id:id(2),displayName:'Criança A',avatarKey:null}];
const family={id:id(1),name:'Família exemplo',timezone:'America/Sao_Paulo',children};
const guardian={kind:'guardian',profile:{id:id(4),displayName:'Responsável'},families:[family]};
const child={kind:'child',profile:children[0],family:{id:family.id,name:family.name}};
const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
const wrap=(port,route,body)=><UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route={route}>{body}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
const template=(n,title)=>({id:id(n),title,description:null,category:'routine',iconKey:'star',durationMinutes:null,points:0,confirmationMode:'guardian',steps:[],groupOnly:true});
const templates=[template(11,'Leitura'),template(12,'Desenho'),template(13,'Mochila')];
const groupItem=(n,t,position,occurrenceId=null,status=null)=>({id:id(n),taskId:t.id,title:t.title,category:t.category,iconKey:t.iconKey,durationMinutes:null,position,occurrenceId,status});
const chooseGroup={id:id(20),title:'Escolha do dia',mode:'choose_one',scheduledDate:'2026-12-31',scheduledTime:null,dayPeriod:'morning',selectedItemId:null,items:templates.map((t,i)=>groupItem(30+i,t,i+1))};
const reorderGroup={id:id(21),title:'Organize a rotina',mode:'reorder',scheduledDate:'2026-12-31',scheduledTime:null,dayPeriod:'afternoon',selectedItemId:null,items:templates.map((t,i)=>groupItem(40+i,t,i+1,id(50+i),i===1?'in_progress':'pending'))};
const basePort=context=>({getContext:async()=>({ok:true,data:context}),subscribeIdentityChange:()=>()=>{}});
test('criança escolhe somente uma alternativa confirmada pelo servidor e reordena sem simular execução',async()=>{
 let groups=[chooseGroup,reorderGroup];
 const getMyChoices=jest.fn(async()=>({ok:true,data:{localDate:'2026-12-31',timezone:family.timezone,groups}}));
 const chooseMyGroupItem=jest.fn(async input=>{
  const updated={...groups[0],selectedItemId:input.itemId,items:groups[0].items.map(item=>({...item,occurrenceId:item.id===input.itemId?id(60):null,status:item.id===input.itemId?'pending':null}))};
  groups=[updated,groups[1]];return {ok:true,data:updated};
 });
 const reorderMyGroup=jest.fn(async input=>{
  const remaining=[...input.orderedItemIds];
  const updated={...groups[1],items:groups[1].items.map((item,index)=>{
   if(item.status!=='pending')return item;
   const nextId=remaining.shift(),nextItem=groups[1].items.find(i=>i.id===nextId);
   if(!nextItem)throw Error('Invalid fixture order');
   return {...nextItem,position:index+1};
  })};
  groups=[groups[0],updated];return {ok:true,data:updated};
 });
 const port={...basePort(child),getMyChoices,chooseMyGroupItem,reorderMyGroup};
 await render(wrap(port,'child',<ChildChoicesSection/>));
 const choice=within(await screen.findByTestId('choice-group-'+chooseGroup.id));
 expect(choice.queryByRole('button',{name:'Abrir atividade Desenho'})).toBeNull();
 await fireEvent.press(choice.getByRole('button',{name:'Escolher Desenho'}));
 expect(await choice.findByText('Sua escolha')).toBeTruthy();
 expect(chooseMyGroupItem).toHaveBeenCalledWith({groupOccurrenceId:chooseGroup.id,itemId:chooseGroup.items[1].id,expectedSelectedItemId:null});
 expect(choice.queryByRole('button',{name:'Abrir atividade Leitura'})).toBeNull();
 expect(choice.queryByRole('button',{name:'Abrir atividade Mochila'})).toBeNull();
 await fireEvent.press(choice.getByRole('button',{name:'Abrir atividade Desenho'}));expect(navigation.push).toHaveBeenCalledWith('/crianca/tarefas/'+id(60));
 const order=()=>within(screen.getByTestId('choice-group-'+reorderGroup.id));
 // Tamagui's disabled native View omits accessible=true; RNTL role matching
 // intentionally excludes it. The host retains exact accessibilityLabel,
 // role and disabled state; assert those props and blocked activation.
 const up=await screen.findByLabelText('Subir Desenho',{exact:true});
 const down=screen.getByLabelText('Descer Desenho',{exact:true});
 for(const control of [up,down]){
  expect(control.props.accessibilityRole).toBe('button');
  expect(control.props.accessibilityState.disabled).toBe(true);
  expect(control).toBeDisabled();
  await fireEvent.press(control);
 }
 expect(reorderMyGroup).not.toHaveBeenCalled();
 await waitFor(()=>expect(screen.getByRole('button',{name:'Subir Mochila'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Subir Mochila'}));
 await waitFor(()=>expect(order().getAllByText(/^[123]\. (?:Leitura|Desenho|Mochila)$/).map(n=>n.props.children)).toEqual(['1. Mochila','2. Desenho','3. Leitura']));
 expect(reorderMyGroup).toHaveBeenCalledWith({groupOccurrenceId:reorderGroup.id,orderedItemIds:[reorderGroup.items[2].id,reorderGroup.items[0].id]});
});
test('responsável altera preferência global e grupo de escolha exige três alternativas',async()=>{
 let overlap=true,groups=[];
 const getMyTaskOverlapPreference=jest.fn(async()=>({ok:true,data:{allowOverlap:overlap}}));
 const setMyTaskOverlapPreference=jest.fn(async input=>{overlap=input.allowOverlap;return {ok:true,data:input};});
 const listTaskGroups=jest.fn(async()=>({ok:true,data:groups}));
 const listGroupTaskTemplates=jest.fn(async()=>({ok:true,data:templates}));
 const saveTaskGroup=jest.fn(async ({draft})=>{const group={...draft,id:id(70),familyId:family.id};groups=[group];return {ok:true,data:group};});
 const getMyChoices=jest.fn(async()=>({ok:false,error:'forbidden'}));
 const archiveTaskGroup=jest.fn();
 const port={...basePort(guardian),getMyChoices,listTaskGroups,listGroupTaskTemplates,getMyTaskOverlapPreference,setMyTaskOverlapPreference,saveTaskGroup,archiveTaskGroup};
 await render(wrap(port,'guardian',<TaskGroupsScreen/>));
 expect(await screen.findByRole('button',{name:'Permitir repetição',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Evitar repetição'}));
 expect(await screen.findByRole('button',{name:'Evitar repetição',selected:true})).toBeTruthy();
 expect(setMyTaskOverlapPreference).toHaveBeenCalledWith({allowOverlap:false});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Novo grupo de escolhas'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Novo grupo de escolhas'}));
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Escolha de estudo');
 await fireEvent.changeText(screen.getByLabelText('Data inicial'),'2026-12-31');
 await fireEvent.press(screen.getByRole('button',{name:'Criança A'}));
 await fireEvent.press(screen.getByRole('button',{name:'Leitura'}));
 await fireEvent.press(screen.getByRole('button',{name:'Desenho'}));
 await fireEvent.press(screen.getByRole('button',{name:'Salvar grupo'}));
 expect(await screen.findByText('Selecione exatamente três atividades.')).toBeTruthy();
 expect(saveTaskGroup).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByRole('button',{name:'Mochila'}));
 await fireEvent.press(screen.getByRole('button',{name:'Salvar grupo'}));
 expect(await screen.findByText('Escolha de estudo')).toBeTruthy();
 expect(getMyChoices).not.toHaveBeenCalled();
 expect(saveTaskGroup).toHaveBeenCalledWith({familyId:family.id,groupId:null,draft:{title:'Escolha de estudo',mode:'choose_one',recurrence:'once',startsOn:'2026-12-31',endsOn:null,weekdays:null,scheduledTime:null,dayPeriod:'morning',childIds:[children[0].id],itemTaskIds:templates.map(t=>t.id)}});
 await fireEvent.press(screen.getByRole('button',{name:'Arquivar grupo Escolha de estudo'}));
 expect(await screen.findByText('As sessões de hoje em diante ainda não iniciadas serão canceladas. Se já houver alguma atividade iniciada ou concluída, a sessão inteira será mantida, inclusive as pendentes. O histórico permanece.',{exact:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Manter grupo'}));
 expect(archiveTaskGroup).not.toHaveBeenCalled();
});

test('background model catalog failure keeps unsaved group draft and item selection mounted',async()=>{
 let queryClient;
 function Probe(){queryClient=useQueryClient();return null;}
 let failCatalog=false;
 const listGroupTaskTemplates=jest.fn(async()=>failCatalog?{ok:false,error:'unavailable'}:{ok:true,data:templates});
 const getMyChoices=jest.fn(async()=>({ok:false,error:'forbidden'}));
 const saveTaskGroup=jest.fn();
 const port={...basePort(guardian),getMyChoices,listTaskGroups:async()=>({ok:true,data:[]}),listGroupTaskTemplates,getMyTaskOverlapPreference:async()=>({ok:true,data:{allowOverlap:true}}),saveTaskGroup};
 await render(wrap(port,'guardian',<><Probe/><TaskGroupsScreen/></>));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Novo grupo de escolhas'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Novo grupo de escolhas'}));
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Rascunho preservado');
 await fireEvent.press(screen.getByRole('button',{name:'Leitura'}));
 const catalogQueries=()=>queryClient.getQueryCache().findAll({queryKey:['task-group-templates']});
 failCatalog=true;
 await act(async()=>{await queryClient.invalidateQueries({queryKey:['task-group-templates']});});
 await waitFor(()=>expect(catalogQueries().map(q=>q.state.status)).toEqual(['error']));
 expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('Rascunho preservado');
 expect(screen.getByRole('button',{name:'Leitura',selected:true})).toBeTruthy();
 failCatalog=false;
 await act(async()=>{await queryClient.invalidateQueries({queryKey:['task-group-templates']});});
 await waitFor(()=>expect(catalogQueries().map(q=>q.state.status)).toEqual(['success']));
 await waitFor(()=>expect(screen.queryByText('Não foi possível carregar')).toBeNull());
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('Rascunho preservado');
 expect(screen.getByRole('button',{name:'Leitura',selected:true})).toBeTruthy();
 expect(saveTaskGroup).not.toHaveBeenCalled();
 expect(getMyChoices).not.toHaveBeenCalled();
});

test('Atualizar Meu dia also refreshes server-authoritative choice groups in the same child scope',async()=>{
 let current=[chooseGroup];
 const getMyDay=jest.fn(async()=>({ok:true,data:{localDate:'2026-12-31',timezone:family.timezone,occurrences:[]}}));
 const getMyChoices=jest.fn(async()=>({ok:true,data:{localDate:'2026-12-31',timezone:family.timezone,groups:current}}));
 const port={...basePort(child),getMyDay,getMyChoices};
 await render(wrap(port,'child',<ChildScreen/>));
 expect(await screen.findByText('Escolha do dia')).toBeTruthy();
 current=[{...chooseGroup,title:'Escolha atualizada pelo servidor'}];
 const priorDay=getMyDay.mock.calls.length,priorChoices=getMyChoices.mock.calls.length;
 await fireEvent.press(screen.getByRole('button',{name:'Atualizar Meu dia'}));
 expect(await screen.findByText('Escolha atualizada pelo servidor')).toBeTruthy();
 expect(screen.queryByText('Escolha do dia')).toBeNull();
 expect(getMyDay.mock.calls.length).toBeGreaterThan(priorDay);
 expect(getMyChoices.mock.calls.length).toBeGreaterThan(priorChoices);
});
function RevalidateGroupProbe(){
 const {refresh,state}=useFamilyAccess();
 const status=state.status==='ready'?state.context.kind+(state.context.kind==='guardian'?':'+state.context.profile.id+':'+state.context.families.map(f=>f.id).join(','):''):state.status==='error'?'error:'+state.error:state.status;
 return <><Text testID="group-scope">{status}</Text><Pressable accessibilityRole="button" onPress={refresh}><Text>Revalidar acesso de teste</Text></Pressable></>;
}
function guardianFixture(port){
 return <UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><RevalidateGroupProbe/><AccessRouteBoundary route="guardian"><TaskGroupsScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
}
async function verifyGroupScope(value){
 await act(async()=>{await fireEvent.press(screen.getByRole('button',{name:'Revalidar acesso de teste'}));});
 const expected=value.ok?value.data.kind+(value.data.kind==='guardian'?':'+value.data.profile.id+':'+value.data.families.map(f=>f.id).join(','):''):'error:'+value.error;
 await waitFor(()=>expect(screen.getByTestId('group-scope')).toHaveTextContent(expected));
}
test('group and model drafts are hidden during unavailable access and restored only to the same authorized scope',async()=>{
 let response={ok:true,data:guardian};
 const port={...basePort(guardian),getContext:async()=>response,getMyChoices:async()=>({ok:false,error:'forbidden'}),listTaskGroups:async()=>({ok:true,data:[]}),listGroupTaskTemplates:async()=>({ok:true,data:templates}),getMyTaskOverlapPreference:async()=>({ok:true,data:{allowOverlap:true}})};
 const view=await render(guardianFixture(port));
 const revalidate=async value=>{response=value;await verifyGroupScope(value);};
 const hide=async()=>{await revalidate({ok:false,error:'unavailable'});expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();expect(screen.queryByTestId('group-editor')).toBeNull();expect(screen.queryByTestId('group-template-editor')).toBeNull();};
 const enterGroup=async()=>{await waitFor(()=>expect(screen.getByRole('button',{name:'Novo grupo de escolhas'})).toBeEnabled());await fireEvent.press(screen.getByRole('button',{name:'Novo grupo de escolhas'}));};
 await enterGroup();
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Grupo privado');
 await fireEvent.press(screen.getByRole('button',{name:'Leitura'}));
 await hide();await revalidate({ok:true,data:guardian});
 expect((await screen.findByLabelText('Título do grupo')).props.value).toBe('Grupo privado');
 expect(screen.getByRole('button',{name:'Leitura',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Cancelar'}));
 await fireEvent.press(await screen.findByRole('button',{name:'Novo modelo de atividade'}));
 await fireEvent.changeText(screen.getByLabelText('Título'),'Modelo privado');
 expect(screen.getByTestId('task-difficulty-selector').props.accessibilityLabel).toBe('Dificuldade: Simples 2 pontos');
 await fireEvent.press(screen.getByRole('button',{name:'Personalizar tarefa'}));
 await fireEvent.press(screen.getByRole('button',{name:'Adicionar etapa'}));
 await fireEvent.changeText(screen.getByLabelText('Instrução da etapa 1'),'Etapa privada');
 await hide();await revalidate({ok:true,data:guardian});
 expect((await screen.findByLabelText('Título')).props.value).toBe('Modelo privado');
 await fireEvent.press(screen.getByRole('button',{name:'Personalizar tarefa'}));
 expect(screen.getByLabelText('Instrução da etapa 1').props.value).toBe('Etapa privada');
 await revalidate({ok:true,data:{kind:'revoked'}});
 expect(screen.queryByTestId('group-template-editor')).toBeNull();
 await revalidate({ok:true,data:guardian});
 await fireEvent.press(await screen.findByRole('button',{name:'Novo modelo de atividade'}));
 expect(screen.getByLabelText('Título').props.value).toBe('');
 expect(screen.queryByLabelText('Instrução da etapa 1')).toBeNull();
 await fireEvent.press(screen.getByRole('button',{name:'Cancelar'}));await enterGroup();
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Não compartilhar');
 await revalidate({ok:true,data:{...guardian,profile:{...guardian.profile,id:id(99)}}});
 expect(screen.queryByTestId('group-editor')).toBeNull();
 await revalidate({ok:true,data:guardian});await enterGroup();
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('');
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Família privada');
 await revalidate({ok:true,data:{...guardian,families:[]}});
 expect(screen.queryByTestId('group-editor')).toBeNull();
 await revalidate({ok:true,data:guardian});await enterGroup();
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('');
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Não compartilhar outro cliente');
 await view.rerender(guardianFixture({...port}));
 await waitFor(()=>expect(screen.queryByTestId('group-editor')).toBeNull());
 await revalidate({ok:true,data:guardian});await enterGroup();
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('');
});
test('recovered group edit re-reads current authorized target and does not reveal removed group draft',async()=>{
 let response={ok:true,data:guardian};
 const item={id:id(70),familyId:family.id,title:'Grupo original',mode:'choose_one',recurrence:'once',startsOn:'2026-12-31',endsOn:null,weekdays:null,scheduledTime:null,dayPeriod:'morning',childIds:[children[0].id],itemTaskIds:templates.map(t=>t.id)};
 let groups=[item];
 const listTaskGroups=jest.fn(async()=>({ok:true,data:groups}));
 const port={...basePort(guardian),getContext:async()=>response,getMyChoices:async()=>({ok:false,error:'forbidden'}),listTaskGroups,listGroupTaskTemplates:async()=>({ok:true,data:templates}),getMyTaskOverlapPreference:async()=>({ok:true,data:{allowOverlap:true}})};
 await render(guardianFixture(port));
 const revalidate=async value=>{response=value;await verifyGroupScope(value);};
 await waitFor(()=>expect(screen.getByRole('button',{name:'Editar grupo Grupo original'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Editar grupo Grupo original'}));
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Alteração privada');
 await revalidate({ok:false,error:'unavailable'});
 expect(screen.queryByTestId('group-editor')).toBeNull();
 const calls=listTaskGroups.mock.calls.length;
 groups=[];await revalidate({ok:true,data:guardian});
 expect(await screen.findByText('O grupo ou modelo não está mais disponível.')).toBeTruthy();
 expect(screen.queryByTestId('group-editor')).toBeNull();
 expect(listTaskGroups.mock.calls.length).toBeGreaterThan(calls);
 // Even if the server later exposes the target again, the discarded form stays gone.
 await revalidate({ok:false,error:'unavailable'});groups=[item];await revalidate({ok:true,data:guardian});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Editar grupo Grupo original'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Editar grupo Grupo original'}));
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('Grupo original');
});

test.each(['task-group-templates','task-groups-guardian'])('explicit scoped denial of %s discards cached private draft before access-context changes',async queryKey=>{
 let queryClient,denied=false;
 function Probe(){queryClient=useQueryClient();return null;}
 const listTaskGroups=jest.fn(async()=>denied&&queryKey==='task-groups-guardian'?{ok:false,error:'forbidden'}:{ok:true,data:[]});
 const listGroupTaskTemplates=jest.fn(async()=>denied&&queryKey==='task-group-templates'?{ok:false,error:'forbidden'}:{ok:true,data:templates});
 const port={...basePort(guardian),getMyChoices:async()=>({ok:false,error:'forbidden'}),listTaskGroups,listGroupTaskTemplates,getMyTaskOverlapPreference:async()=>({ok:true,data:{allowOverlap:true}})};
 await render(wrap(port,'guardian',<><Probe/><TaskGroupsScreen/></>));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Novo grupo de escolhas'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Novo grupo de escolhas'}));
 await fireEvent.changeText(screen.getByLabelText('Título do grupo'),'Rascunho que não pode voltar');
 await fireEvent.press(screen.getByRole('button',{name:'Leitura'}));
 denied=true;
 await act(async()=>{await queryClient.invalidateQueries({queryKey:[queryKey]});});
 expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
 expect(screen.queryByTestId('group-editor')).toBeNull();
 expect(screen.queryByText('Leitura')).toBeNull();
 expect(screen.queryByRole('button',{name:'Novo grupo de escolhas'})).toBeNull();
 denied=false;
 await act(async()=>{await queryClient.invalidateQueries({queryKey:[queryKey]});});
 await waitFor(()=>expect(screen.getByRole('button',{name:'Novo grupo de escolhas'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Novo grupo de escolhas'}));
 expect(screen.getByLabelText('Título do grupo').props.value).toBe('');
 expect(screen.getByRole('button',{name:'Leitura',selected:false})).toBeTruthy();
});

test('historical cancellation is visible without an active ordinal or action; remaining slots retain authoritative positions',async()=>{
 const cancelledOrder={...reorderGroup,items:[
  {...reorderGroup.items[0],status:'cancelled',position:1},
  {...reorderGroup.items[1],status:'pending',position:1},
  {...reorderGroup.items[2],status:'pending',position:3},
 ]};
 const cancelledAlternate={...chooseGroup,items:[
  {...chooseGroup.items[0],status:'cancelled',occurrenceId:id(61)},
  {...chooseGroup.items[1],status:'pending',occurrenceId:id(62)},
  chooseGroup.items[2],
 ],selectedItemId:chooseGroup.items[1].id};
 const cancelledSelected={...chooseGroup,id:id(22),items:[
  {...chooseGroup.items[0],status:'cancelled',occurrenceId:id(63)},
  chooseGroup.items[1],chooseGroup.items[2],
 ],selectedItemId:chooseGroup.items[0].id};
 const getMyChoices=jest.fn(async()=>({ok:true,data:{localDate:'2026-12-31',timezone:family.timezone,groups:[cancelledOrder,cancelledAlternate,cancelledSelected]}}));
 const chooseMyGroupItem=jest.fn(async()=>({ok:false,error:'unavailable'}));
 const reorderMyGroup=jest.fn(async()=>({ok:false,error:'unavailable'}));
 await render(wrap({...basePort(child),getMyChoices,chooseMyGroupItem,reorderMyGroup},'child',<ChildChoicesSection/>));
 const order=within(await screen.findByTestId('choice-group-'+cancelledOrder.id));
 expect(order.getByText('Leitura',{exact:true})).toBeTruthy();
 expect(order.getByText('Cancelada',{exact:true})).toBeTruthy();
 expect(order.getAllByText(/^\d+\. (?:Leitura|Desenho|Mochila)$/).map(n=>n.props.children)).toEqual(['1. Desenho','3. Mochila']);
 for(const label of ['Subir Leitura','Descer Leitura','Abrir atividade Leitura','Ver atividade Leitura'])expect(order.queryByLabelText(label,{exact:true})).toBeNull();
 const alternate=within(screen.getByTestId('choice-group-'+cancelledAlternate.id));
 expect(alternate.getByText('Cancelada',{exact:true})).toBeTruthy();
 expect(alternate.getByText('Você pode escolher uma das atividades disponíveis.',{exact:true})).toBeTruthy();
 expect(alternate.queryByLabelText('Escolher Leitura',{exact:true})).toBeNull();
 expect(alternate.queryByLabelText('Ver atividade Leitura',{exact:true})).toBeNull();
 expect(alternate.getByRole('button',{name:'Escolher Mochila'})).toBeEnabled();
 expect(alternate.getByRole('button',{name:'Abrir atividade Desenho'})).toBeEnabled();
 const selected=within(screen.getByTestId('choice-group-'+cancelledSelected.id));
 expect(selected.getByText('Sua escolha',{exact:true})).toBeTruthy();
 expect(selected.getByText('Sua escolha foi cancelada.',{exact:true})).toBeTruthy();
 expect(selected.getByText('Cancelada',{exact:true})).toBeTruthy();
 expect(selected.queryByLabelText('Ver atividade Leitura',{exact:true})).toBeNull();
 expect(selected.getByLabelText('Escolher Desenho',{exact:true})).toBeDisabled();
 expect(selected.getByLabelText('Escolher Mochila',{exact:true})).toBeDisabled();
 expect(chooseMyGroupItem).not.toHaveBeenCalled();
 await fireEvent.press(order.getByRole('button',{name:'Subir Mochila'}));
 expect(reorderMyGroup).toHaveBeenCalledWith({groupOccurrenceId:cancelledOrder.id,orderedItemIds:[cancelledOrder.items[2].id,cancelledOrder.items[1].id]});
});
