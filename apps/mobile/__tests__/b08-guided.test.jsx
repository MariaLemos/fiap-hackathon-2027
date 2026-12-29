import React from 'react';
import {Text} from 'react-native';
import {render,screen,fireEvent,waitFor,act} from '@testing-library/react-native';
import {UIProvider} from '@hackathon/ui';
import {FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,TaskDetailsScreen,ChildScreen,createTimerStore} from '@hackathon/presentation';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const child={kind:'child',profile:{id:id(1),displayName:'Criança B08',avatarKey:null},family:{id:id(2),name:'Família B08'}};
const occurrenceId=id(3);
const steps=[{id:id(4),position:1,instruction:'Preparar o espaço',durationMinutes:1,done:false},{id:id(5),position:2,instruction:'Ler o capítulo',durationMinutes:null,done:false}];
const initial={id:occurrenceId,title:'Leitura guiada',description:null,category:'school',iconKey:'book',status:'pending',durationMinutes:3,steps};
const nav={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
const wrap=(port,timerStore,active=true,content=<TaskDetailsScreen id={occurrenceId}/>)=><UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture" active={active} timerStore={timerStore}><AccessRouteBoundary route="child">{content}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
function fixture(){
 let task=initial,context=child;
 const getMyTask=jest.fn(async()=>({ok:true,data:task}));
 const startMyTask=jest.fn(async()=>{task={...task,status:'in_progress'};return {ok:true,data:task};});
 const completeMyTaskStep=jest.fn(async input=>{task={...task,steps:task.steps.map(s=>s.id===input.stepId?{...s,done:true}:s)};return {ok:true,data:task};});
 const getMyDay=jest.fn(async()=>({ok:true,data:{localDate:'2026-12-29',timezone:'America/Sao_Paulo',occurrences:[{id:occurrenceId,title:task.title,category:task.category,iconKey:task.iconKey,status:task.status,scheduledDate:'2026-12-29',dayPeriod:'morning',scheduledTime:null}]}}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context}),getMyTask,startMyTask,completeMyTaskStep,getMyDay};
 const values=new Map(),writes=jest.fn(async(k,v)=>{values.set(k,v);}),timerStore=createTimerStore({getItem:async k=>values.get(k)??null,setItem:writes,removeItem:async k=>{values.delete(k);}},'fixture');
 return {port,timerStore,writes,values,remoteContext:next=>{context=next;},get task(){return task;},remoteStatus:status=>{task={...task,status};}};
}
const press=async label=>{const button=await screen.findByRole('button',{name:label});await waitFor(()=>expect(button).toBeEnabled());await fireEvent.press(button);};
test('Meu dia abre ocorrência real e detalhe inválido não consulta servidor',async()=>{
 const f=fixture();const rendered=await render(wrap(f.port,f.timerStore,true,<ChildScreen/>));
 await press('Abrir atividade Leitura guiada');expect(nav.push).toHaveBeenCalledWith('/crianca/tarefas/'+occurrenceId);
 await rendered.rerender(wrap(f.port,f.timerStore,true,<TaskDetailsScreen id="desconhecido"/>));
 expect(await screen.findByText('Identificador inválido.')).toBeTruthy();expect(f.port.getMyTask).not.toHaveBeenCalled();
});
test('etapas reais, relógio independente, foco, fallback explícito e última etapa ainda em andamento',async()=>{
 jest.useFakeTimers();
 try{
  const f=fixture();const rendered=await render(wrap(f.port,f.timerStore));
  await press('Começar atividade');expect(f.port.startMyTask).toHaveBeenCalledWith({occurrenceId});
  expect(await screen.findByText('ETAPA 1 DE 2')).toBeTruthy();
  await press('Iniciar relógio');expect(await screen.findByRole('button',{name:'Pausar relógio'})).toBeTruthy();expect(screen.getByTestId('guided-clock-value')).toHaveTextContent('01:00');
  await act(async()=>{jest.advanceTimersByTime(10000);});
  expect(screen.getByTestId('guided-clock-value')).toHaveTextContent('00:50');
  await press('Pausar relógio');expect(await screen.findByText('Pausado')).toBeTruthy();
  await press('Entrar no foco');expect(screen.queryByTestId('guided-step-list')).toBeNull();
  expect(screen.getByText('Precisa de ajuda?')).toBeTruthy();
  expect(screen.queryByText('Enviar pedido')).toBeNull();
  await rendered.rerender(wrap(f.port,f.timerStore,false));
  await act(async()=>{jest.advanceTimersByTime(50000);});
  await rendered.rerender(wrap(f.port,f.timerStore,true));
  expect(await screen.findByText('Pausado')).toBeTruthy();expect(screen.getByTestId('guided-clock-value')).toHaveTextContent('00:50');
  await press('Retomar relógio');expect(await screen.findByRole('button',{name:'Pausar relógio'})).toBeTruthy();const writes=f.writes.mock.calls.length;
  await act(async()=>{jest.advanceTimersByTime(51000);});
  expect(await screen.findByText('O tempo acabou. Você pode continuar no seu ritmo.')).toBeTruthy();
  expect(f.port.completeMyTaskStep).not.toHaveBeenCalled();expect(f.writes).toHaveBeenCalledTimes(writes);
  await press('Marcar etapa como feita');
  expect(await screen.findByText('ETAPA 2 DE 2')).toBeTruthy();expect(f.port.completeMyTaskStep).toHaveBeenLastCalledWith({occurrenceId,stepId:id(4)});
  const input=await screen.findByLabelText('Duração do relógio (minutos)');expect(input.props.value).toBe('10');
  await fireEvent.changeText(input,'0');await press('Iniciar relógio');expect(await screen.findByText('Escolha minutos inteiros positivos.')).toBeTruthy();
  await fireEvent.changeText(input,'2');await press('Iniciar relógio');expect(await screen.findByRole('button',{name:'Pausar relógio'})).toBeTruthy();expect(screen.getByTestId('guided-clock-value')).toHaveTextContent('02:00');
  await press('Marcar etapa como feita');
  expect(await screen.findByText('Etapas feitas')).toBeTruthy();expect(f.port.completeMyTaskStep).toHaveBeenLastCalledWith({occurrenceId,stepId:id(5)});
  expect(screen.queryByRole('button',{name:'Marcar etapa como feita'})).toBeNull();expect(f.task.status).toBe('in_progress');
 }finally{jest.useRealTimers();}
});
test('encerramento remoto não conserva controle de foco nem relógio ativo',async()=>{
 jest.useFakeTimers();
 try{
  const f=fixture();await render(wrap(f.port,f.timerStore));await press('Começar atividade');await press('Iniciar relógio');expect(await screen.findByRole('button',{name:'Pausar relógio'})).toBeTruthy();await press('Entrar no foco');
  expect(await screen.findByText('Modo foco')).toBeTruthy();f.remoteStatus('cancelled');
  await act(async()=>{jest.advanceTimersByTime(6000);});
  expect(await screen.findByText('Atividade indisponível para execução')).toBeTruthy();
  expect(screen.queryByText('Modo foco')).toBeNull();expect(screen.queryByTestId('guided-clock')).toBeNull();
  expect(f.port.completeMyTaskStep).not.toHaveBeenCalled();
  await waitFor(async()=>expect(await f.timerStore.read({profileId:child.profile.id,familyId:child.family.id,occurrenceId,stepId:id(4)})).toBeNull());
 }finally{jest.useRealTimers();}
});

test('revogação real do contexto retira a execução e apaga índice e relógio persistidos',async()=>{
 nav.replace.mockClear();jest.useFakeTimers();
 try{
  const f=fixture();await render(wrap(f.port,f.timerStore));await press('Começar atividade');await press('Iniciar relógio');await press('Pausar relógio');await press('Entrar no foco');
  expect(await screen.findByText('Modo foco')).toBeTruthy();expect(f.values.size).toBeGreaterThan(0);
  f.remoteContext({kind:'revoked'});await act(async()=>{jest.advanceTimersByTime(6000);});
  await waitFor(()=>expect(nav.replace).toHaveBeenCalledWith('/parear'));
  await waitFor(()=>expect(f.values.size).toBe(0));expect(screen.queryByText('Modo foco')).toBeNull();expect(screen.queryByTestId('guided-clock')).toBeNull();expect(screen.queryByRole('button',{name:'Marcar etapa como feita'})).toBeNull();
  expect(f.port.completeMyTaskStep).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});
test('troca verificada para outra criança limpa relógios antigos mesmo sem abrir nova atividade',async()=>{
 jest.useFakeTimers();
 try{
  const f=fixture();const rendered=await render(wrap(f.port,f.timerStore));await press('Começar atividade');await press('Iniciar relógio');await press('Pausar relógio');
  expect(await screen.findByText('Pausado')).toBeTruthy();expect(f.values.size).toBeGreaterThan(0);
  await rendered.rerender(wrap(f.port,f.timerStore,true,<ChildScreen/>));
  expect(await screen.findByText('Olá, Criança B08!')).toBeTruthy();
  f.remoteContext({...child,profile:{...child.profile,id:id(6),displayName:'Outro perfil B08'}});
  await act(async()=>{jest.advanceTimersByTime(6000);});
  expect(await screen.findByText('Olá, Outro perfil B08!')).toBeTruthy();
  await waitFor(()=>expect(f.values.size).toBe(0));expect(screen.queryByTestId('guided-clock')).toBeNull();expect(f.port.completeMyTaskStep).not.toHaveBeenCalled();
 }finally{jest.useRealTimers();}
});
