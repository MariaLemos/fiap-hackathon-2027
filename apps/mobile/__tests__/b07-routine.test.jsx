import React from 'react';
import { Text } from 'react-native';
import { render,screen,fireEvent,waitFor,within,act } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { ChildScreen,WeekContent,WeeklyRoutineScreen,TaskDefinitionScreen,FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,useFamilyAccess } from '@hackathon/presentation';
const id=n=>'00000000-0000-4000-8000-00000000000'+n;
const children=[{id:id(2),displayName:'Criança A',avatarKey:null},{id:id(3),displayName:'Criança B',avatarKey:null}];
const family={id:id(1),name:'Família',timezone:'America/Sao_Paulo',children};
const child={kind:'child',profile:children[0],family:{id:family.id,name:family.name}};
const guardian={kind:'guardian',profile:{id:id(4),displayName:'Guardião'},families:[family]};
const first={id:id(5),title:'Leitura da manhã',scheduledDate:'2026-12-28',scheduledTime:'08:00',dayPeriod:null,category:'school',iconKey:'book',status:'pending'};
const day={localDate:'2026-12-28',timezone:family.timezone,occurrences:[first,{...first,id:id(6),title:'Prática à tarde',scheduledTime:null,dayPeriod:'afternoon',status:'awaiting_approval'},{...first,id:id(7),title:'Cancelada privada',status:'cancelled'}]};
const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
const wrap=(port,route,children)=><UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route={route}>{children}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
test('Meu dia exibe destaque único, períodos e status, sem segunda identidade e sem cancelada',async()=>{
 let fail=false;
 const getMyDay=jest.fn(async()=>fail?{ok:false,error:'unavailable'}:{ok:true,data:day});
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:child}),getMyDay};
 await render(wrap(port,'child',<ChildScreen/>));
 const hero=within(await screen.findByTestId('routine-hero'));
 expect(hero.getByText('Leitura da manhã')).toBeTruthy();
 const reference=within(screen.getByTestId('routine-featured-reference'));
 expect(reference.getByText('Leitura da manhã')).toBeTruthy();expect(reference.getByText('Em destaque acima')).toBeTruthy();
 for(const period of ['morning','afternoon','evening'])expect(screen.getByTestId('routine-period-'+period+'-header')).toBeTruthy();
 expect(screen.getByText('Prática à tarde')).toBeTruthy();
 expect(screen.getByText('Aguardando confirmação')).toBeTruthy();
 expect(screen.getByText('Noite')).toBeTruthy();expect(screen.queryByText('Cancelada privada')).toBeNull();
 expect(getMyDay.mock.calls[0]).toEqual([]);
 fail=true;await fireEvent.press(screen.getByRole('button',{name:'Atualizar Meu dia'}));
 expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
 expect(screen.queryByText('Leitura da manhã')).toBeNull();
 fail=false;await fireEvent.press(screen.getByRole('button',{name:'Tentar novamente'}));
 expect(within(await screen.findByTestId('routine-hero')).getByText('Leitura da manhã')).toBeTruthy();
});
test('painel troca filho e semana sem reaproveitar resultados do anterior',async()=>{
 const getChildWeek=jest.fn(async input=>({ok:true,data:{...day,weekStart:input.weekStart??'2026-12-28',weekEnd:input.weekStart?'2026-12-27':'2027-01-03',occurrences:input.weekStart?[]:input.childId===children[0].id?[{...first,status:'completed'}]:[{...first,id:id(8),title:'Rotina exclusiva B',status:'awaiting_approval'}]}}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:guardian}),getMyDay:jest.fn(),getChildWeek};
 await render(wrap(port,'guardian',<WeeklyRoutineScreen/>));
 expect(await screen.findByText('Leitura da manhã')).toBeTruthy();
 expect(await screen.findByText('Rotina exclusiva B')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-completed')).getByText('1')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-awaiting')).getByText('1')).toBeTruthy();
 await fireEvent.press(await screen.findByRole('button',{name:'Criança A'}));
 expect(await screen.findByText('Leitura da manhã')).toBeTruthy();
 const completed=within(screen.getByTestId('routine-count-completed'));
 expect(completed.getByText('1',{exact:true})).toBeTruthy();
 expect(completed.getByText('Concluídas',{exact:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Criança B'}));
 expect(await screen.findByText('Rotina exclusiva B')).toBeTruthy();
 expect(screen.queryByText('Leitura da manhã')).toBeNull();
 const awaiting=within(screen.getByTestId('routine-count-awaiting'));
 expect(awaiting.getByText('1',{exact:true})).toBeTruthy();
 expect(awaiting.getByText('Aguardando confirmação',{exact:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Semana anterior'}));
 expect(await screen.findByText('Nenhuma atividade nesta semana para Criança B.')).toBeTruthy();
 expect(screen.queryByText('Rotina exclusiva B')).toBeNull();
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByRole('button',{name:'Criança A'}));
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[0].id,weekStart:'2026-12-21'}));
 expect(screen.queryByText('Leitura da manhã')).toBeNull();
});

test.each(['error','localDate','weekStart','weekEnd','timezone'])('semana familiar oculta resultados parciais por %s e recupera após nova tentativa',async fault=>{
 let recover=false;
 const week={...day,weekStart:'2026-12-28',weekEnd:'2027-01-03'};
 const getChildWeek=jest.fn(async input=>{
  const a=input.childId===children[0].id;
  const data={...week,occurrences:a?[{...first,status:'completed'}]:[{...first,id:id(8),title:'Rotina exclusiva B',status:'awaiting_approval'}]};
  if(!a&&!recover){
   if(fault==='error')return {ok:false,error:'unavailable'};
   const mismatches={localDate:'2026-12-29',weekStart:'2026-12-21',weekEnd:'2027-01-10',timezone:'America/Manaus'};
   data[fault]=mismatches[fault];
  }
  return {ok:true,data};
 });
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:guardian}),getMyDay:jest.fn(),getChildWeek};
 await render(wrap(port,'guardian',<WeeklyRoutineScreen/>));
 expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
 expect(screen.queryByText('Leitura da manhã')).toBeNull();
 expect(screen.queryByText('Rotina exclusiva B')).toBeNull();
 expect(screen.queryByText('Nenhuma atividade nesta semana.')).toBeNull();
 for(const key of ['completed','pending','awaiting'])expect(screen.queryByTestId('routine-count-'+key)).toBeNull();
 recover=true;
 await fireEvent.press(screen.getByRole('button',{name:'Tentar novamente'}));
 expect(await screen.findByText('Leitura da manhã')).toBeTruthy();
 expect(await screen.findByText('Rotina exclusiva B')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-completed')).getByText('1')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-pending')).getByText('0')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-awaiting')).getByText('1')).toBeTruthy();
 expect(screen.queryByText('Não foi possível carregar')).toBeNull();
 expect(screen.queryByText('Nenhuma atividade nesta semana.')).toBeNull();
 for(const c of children)expect(getChildWeek).toHaveBeenCalledWith({familyId:family.id,childId:c.id,weekStart:undefined});
 expect(getChildWeek).toHaveBeenCalledTimes(4);
});

test('atualização bem-sucedida da programação reconsulta semana futura montada; falha não invalida',async()=>{
 const oneFamily={...family,children:[children[0]]};
 const scope={...guardian,families:[oneFamily]};
 let generated=false,allow=false;
 const getChildWeek=jest.fn(async input=>({ok:true,data:{localDate:day.localDate,timezone:day.timezone,
  weekStart:input.weekStart??'2026-12-28',weekEnd:input.weekStart?'2027-01-10':'2027-01-03',
  occurrences:input.weekStart&&generated?[{...first,scheduledDate:'2027-01-04',title:'Nova ocorrência materializada'}]:[]}}));
 const refreshTaskOccurrences=jest.fn(async()=>{if(!allow)return {ok:false,error:'unavailable'};generated=true;return {ok:true,data:1};});
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:scope}),getMyDay:jest.fn(),getChildWeek,
  listTaskDefinitions:async()=>({ok:true,data:[]}),refreshTaskOccurrences};
 await render(wrap(port,'guardian',<><WeeklyRoutineScreen/><TaskDefinitionScreen/></>));
 expect(await screen.findByText('28 dez – 3 jan')).toBeTruthy();
 expect(screen.getByTestId('routine-week-child-name')).toHaveTextContent(children[0].displayName);
 expect(screen.queryByTestId('routine-week-child-selector')).toBeNull();expect(within(screen.getByTestId('routine-week-range')).getByText('2026 – 2027')).toBeTruthy();
 await waitFor(()=>expect(screen.getByRole('button',{name:'Próxima semana'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Próxima semana'}));
 expect(await screen.findByText('4 jan – 10 jan')).toBeTruthy();expect(within(screen.getByTestId('routine-week-range')).getByText('2027')).toBeTruthy();
 expect(screen.getByText('Nenhuma atividade nesta semana para Criança A.')).toBeTruthy();
 const before=getChildWeek.mock.calls.length;
 await fireEvent.press(screen.getByRole('button',{name:'Atualizar programação'}));
 expect(await screen.findByText('Não foi possível concluir agora. Confira sua conexão e tente novamente.')).toBeTruthy();
 expect(getChildWeek).toHaveBeenCalledTimes(before);
 expect(screen.queryByText('Nova ocorrência materializada')).toBeNull();
 allow=true;await waitFor(()=>expect(screen.getByRole('button',{name:'Atualizar programação'})).toBeEnabled());
 await fireEvent.press(screen.getByRole('button',{name:'Atualizar programação'}));
 expect(await screen.findByText('Programação atualizada pelo servidor.')).toBeTruthy();
 expect(await screen.findByText('Nova ocorrência materializada')).toBeTruthy();
 expect(getChildWeek).toHaveBeenCalledTimes(before+1);
 expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[0].id,weekStart:'2027-01-04'});
});

test('faixa semanal começa no dia local e permite alcançar os dois limites',async()=>{
 const week={...day,localDate:'2026-12-30',weekStart:'2026-12-28',weekEnd:'2027-01-03'};
 await render(<UIProvider><WeekContent week={week}/></UIProvider>);
 await fireEvent(screen.getByTestId('routine-calendar-viewport'),'layout',{nativeEvent:{layout:{width:220,height:300}}});
 const previous=()=>screen.getByTestId('routine-calendar-prev');
 const next=()=>screen.getByTestId('routine-calendar-next');
 await waitFor(()=>expect(previous()).toBeEnabled());
 await fireEvent.press(previous());
 await fireEvent.press(previous());
 expect(previous()).toBeDisabled();
 for(let i=0;i<6;i++)await fireEvent.press(next());
 expect(next()).toBeDisabled();
 for(const date of ['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])expect(screen.getByTestId('routine-calendar-'+date)).toBeTruthy();
});


test('mais do painel abre editor diretamente para criança selecionada e cancela de volta à semana',async()=>{
 const getChildWeek=jest.fn(async()=>({ok:true,data:{...day,weekStart:'2026-12-28',weekEnd:'2027-01-03',occurrences:[]}}));
 const saveTaskDefinition=jest.fn();
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:guardian}),getMyDay:jest.fn(),getChildWeek,
  listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition,archiveTaskDefinition:jest.fn(),refreshTaskOccurrences:jest.fn()};
 function Harness(){
  const [route,setRoute]=React.useState('/adulto/semana');
  const nav={...navigation,push:setRoute,replace:setRoute};
  return <UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian">{route==='/adulto/tarefas'?<TaskDefinitionScreen/>:<WeeklyRoutineScreen/>}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
 }
 await render(<Harness/>);
 await fireEvent.press(await screen.findByRole('button',{name:'Criança B'}));
 expect(await screen.findByText('Nenhuma atividade nesta semana para Criança B.')).toBeTruthy();
 await fireEvent.press(screen.getByTestId('routine-week-new-task'));
 expect(await screen.findByText('Nova tarefa')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Criança B',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Criança A',selected:false})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Cancelar'}));
 expect(await screen.findByText('Painel semanal')).toBeTruthy();
 expect(screen.getByTestId('routine-week-new-task')).toBeTruthy();
 expect(saveTaskDefinition).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByTestId('routine-week-manage-tasks'));
 expect(await screen.findByText('Tarefas de Família')).toBeTruthy();
 expect(await screen.findByText('Nada por aqui ainda')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Criança A'}));
 expect(await screen.findByText('Nenhuma tarefa para Criança A.')).toBeTruthy();
});


test('volta do editor restaura família, criança e semana; nova identidade não herda seleção',async()=>{
 const otherChild={id:id(8),displayName:'Criança C',avatarKey:null};
 const other={id:id(9),name:'Outra família',timezone:family.timezone,children:[otherChild]};
 let context={...guardian,families:[family,other]},identityChanged,systemBack;
 const returnOrigins=[];
 const getChildWeek=jest.fn(async input=>({ok:true,data:{...day,weekStart:input.weekStart??'2026-12-28',weekEnd:input.weekStart==='2026-12-21'?'2026-12-27':'2027-01-03',occurrences:[]}}));
 const port={subscribeIdentityChange:callback=>{identityChanged=callback;return()=>{};},getContext:async()=>({ok:true,data:context}),getMyDay:jest.fn(),getChildWeek,
  listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:jest.fn(),archiveTaskDefinition:jest.fn(),refreshTaskOccurrences:jest.fn()};
 function Harness(){
  const [route,setRoute]=React.useState('/adulto/semana');
  systemBack=()=>setRoute('/adulto/semana');
  const nav={...navigation,push:setRoute,replace:setRoute,returnToWeek:fromWeekly=>{returnOrigins.push(fromWeekly);setRoute('/adulto/semana');}};
  return <UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian">{route==='/adulto/tarefas'?<TaskDefinitionScreen/>:<WeeklyRoutineScreen/>}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
 }
 await render(<Harness/>);
 expect(await screen.findByText('Escolha a família.')).toBeTruthy();
 expect(screen.getByTestId('routine-week-new-task')).toBeDisabled();
 await fireEvent.press(screen.getByRole('button',{name:'Família'}));
 await fireEvent.press(await screen.findByRole('button',{name:'Criança B'}));
 expect(await screen.findByText('Nenhuma atividade nesta semana para Criança B.')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Semana anterior'}));
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByTestId('routine-week-new-task'));
 expect(await screen.findByText('Nova tarefa')).toBeTruthy();
 expect(screen.getByRole('button',{name:'Criança B',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Cancelar'}));
 expect(returnOrigins).toEqual([true]);
 expect(await screen.findByRole('button',{name:'Família',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Criança B',selected:true})).toBeTruthy();
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByTestId('routine-week-new-task'));
 expect(await screen.findByText('Nova tarefa')).toBeTruthy();
 await fireEvent.changeText(screen.getByLabelText('Título'),'Rascunho abandonado');
 await act(async()=>systemBack());
 expect(await screen.findByRole('button',{name:'Família',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Criança B',selected:true})).toBeTruthy();
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByTestId('routine-week-manage-tasks'));
 expect(await screen.findByText('Tarefas de Família')).toBeTruthy();
 expect(await screen.findByText('Nada por aqui ainda')).toBeTruthy();
 expect(screen.queryByLabelText('Título')).toBeNull();
 expect(port.saveTaskDefinition).not.toHaveBeenCalled();
 // An ordinary same-family editor draft is still recoverable after Back.
 await fireEvent.press(screen.getByRole('button',{name:'Nova tarefa'}));
 await fireEvent.changeText(screen.getByLabelText('Título'),'Rascunho da lista');
 await act(async()=>systemBack());
 expect(await screen.findByRole('button',{name:'Criança B',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByTestId('routine-week-manage-tasks'));
 expect((await screen.findByLabelText('Título')).props.value).toBe('Rascunho da lista');
 // Explicitly selecting a different family must take precedence over the draft.
 await act(async()=>systemBack());
 await fireEvent.press(await screen.findByRole('button',{name:'Outra família'}));
 await fireEvent.press(screen.getByTestId('routine-week-manage-tasks'));
 expect(await screen.findByText('Tarefas de Outra família')).toBeTruthy();
 expect(screen.queryByLabelText('Título')).toBeNull();
 expect(screen.queryByText('Criança B')).toBeNull();
 expect(port.saveTaskDefinition).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByRole('button',{name:'Voltar ao painel semanal'}));
 expect(returnOrigins).toEqual([true,false]);
 await fireEvent.press(await screen.findByRole('button',{name:'Família'}));
 await fireEvent.press(await screen.findByRole('button',{name:'Criança B'}));
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:undefined}));
 await fireEvent.press(screen.getByTestId('routine-week-new-task'));
 expect(await screen.findByText('Nova tarefa')).toBeTruthy();
 expect(screen.getByLabelText('Título').props.value).toBe('');
 // Simulate token/identity transition while the previous editor is mounted.
 await act(async()=>{context={...guardian,profile:{id:id(0),displayName:'Outro guardião'},families:[other]};identityChanged();});
 expect(await screen.findByText('Tarefas de Outra família')).toBeTruthy();
 expect(screen.queryByText('Criança B')).toBeNull();
 await fireEvent.press(screen.getByRole('button',{name:'Voltar ao painel semanal'}));
 expect(await screen.findByText('Nenhuma atividade nesta semana para Criança C.')).toBeTruthy();
 expect(screen.queryByText('Criança B')).toBeNull();
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:other.id,childId:otherChild.id,weekStart:undefined}));
});

test('perda de vínculo na mesma época revoga seleção semanal armazenada',async()=>{
 const otherChild={id:id(8),displayName:'Criança C',avatarKey:null};
 const other={id:id(9),name:'Outra família',timezone:family.timezone,children:[otherChild]};
 let context={...guardian,families:[family,other]};
 const getChildWeek=jest.fn(async input=>({ok:true,data:{...day,weekStart:input.weekStart??'2026-12-28',weekEnd:input.weekStart==='2026-12-21'?'2026-12-27':'2027-01-03',occurrences:[]}}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context}),getMyDay:jest.fn(),getChildWeek,
  listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:jest.fn(),archiveTaskDefinition:jest.fn(),refreshTaskOccurrences:jest.fn()};
 function RevalidateFixture(){const {refresh}=useFamilyAccess();return <Text onPress={()=>{void refresh();}}>Revalidar vínculo fixture</Text>;}
 function Harness(){
  const [route,setRoute]=React.useState('/adulto/semana');
  const nav={...navigation,push:setRoute,replace:setRoute,returnToWeek:()=>setRoute('/adulto/semana')};
  return <UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><RevalidateFixture/><AccessRouteBoundary route="guardian">{route==='/adulto/tarefas'?<TaskDefinitionScreen/>:<WeeklyRoutineScreen/>}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
 }
 await render(<Harness/>);
 await fireEvent.press(await screen.findByRole('button',{name:'Família'}));
 await fireEvent.press(await screen.findByRole('button',{name:'Criança B'}));
 expect(await screen.findByText('Nenhuma atividade nesta semana para Criança B.')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Semana anterior'}));
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByTestId('routine-week-new-task'));
 expect(await screen.findByText('Nova tarefa')).toBeTruthy();
 context={...guardian,families:[other]};
 await fireEvent.press(screen.getByText('Revalidar vínculo fixture'));
 expect(await screen.findByText('Tarefas de Outra família')).toBeTruthy();
 // The old family's restored scope must remain erased even after reauthorization.
 context={...guardian,families:[family,other]};
 await fireEvent.press(screen.getByText('Revalidar vínculo fixture'));
 expect(await screen.findByText('Escolha a família')).toBeTruthy();
 await fireEvent.press(screen.getByRole('button',{name:'Voltar ao painel semanal'}));
 expect(await screen.findByText('Escolha a família.')).toBeTruthy();
 expect(screen.getByTestId('routine-week-new-task')).toBeDisabled();
});
