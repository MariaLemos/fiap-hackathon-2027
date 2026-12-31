import React from 'react';
import { Text } from 'react-native';
import { render,screen,fireEvent,waitFor,within } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { ChildScreen,WeekContent,WeeklyRoutineScreen,TaskDefinitionScreen,FamilyAccessProvider,NavigationProvider,AccessRouteBoundary } from '@hackathon/presentation';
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
 expect(await screen.findByText('Nenhuma atividade nesta semana.')).toBeTruthy();
 expect(screen.queryByText('Rotina exclusiva B')).toBeNull();
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[1].id,weekStart:'2026-12-21'}));
 await fireEvent.press(screen.getByRole('button',{name:'Criança A'}));
 await waitFor(()=>expect(getChildWeek).toHaveBeenLastCalledWith({familyId:family.id,childId:children[0].id,weekStart:'2026-12-21'}));
 expect(screen.queryByText('Leitura da manhã')).toBeNull();
});

test.each([
 ['falha na consulta',null],
 ['data local divergente',{localDate:'2026-12-29'}],
 ['início da semana divergente',{weekStart:'2026-12-21'}],
 ['fim da semana divergente',{weekEnd:'2026-12-27'}],
 ['fuso divergente',{timezone:'UTC'}]
])('painel consolidado rejeita %s e recupera ao tentar novamente',async(_scenario,divergence)=>{
 let compatible=false;
 const getChildWeek=jest.fn(async input=>{
  const second=input.childId===children[1].id;
  if(second&&!compatible&&!divergence)return {ok:false,error:'unavailable'};
  return {ok:true,data:{...day,weekStart:'2026-12-28',weekEnd:'2027-01-03',
   occurrences:[{...first,id:second?id(8):first.id,title:second?'Rotina exclusiva B':'Rotina exclusiva A',status:second?'awaiting_approval':'completed'}],
   ...(second&&!compatible?divergence:{})}};
 });
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:guardian}),getMyDay:jest.fn(),getChildWeek};
 await render(wrap(port,'guardian',<WeeklyRoutineScreen/>));
 expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
 await waitFor(()=>expect(getChildWeek).toHaveBeenCalledTimes(2));
 for(const name of ['routine-count-completed','routine-count-pending','routine-count-awaiting'])expect(screen.queryByTestId(name)).toBeNull();
 expect(screen.queryByText('Rotina exclusiva A')).toBeNull();
 expect(screen.queryByText('Rotina exclusiva B')).toBeNull();
 expect(screen.queryByText('Nenhuma atividade nesta semana.')).toBeNull();
 compatible=true;
 await fireEvent.press(screen.getByRole('button',{name:'Tentar novamente'}));
 expect(await screen.findByText('Rotina exclusiva A')).toBeTruthy();
 expect(await screen.findByText('Rotina exclusiva B')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-completed')).getByText('1')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-pending')).getByText('0')).toBeTruthy();
 expect(within(screen.getByTestId('routine-count-awaiting')).getByText('1')).toBeTruthy();
 expect(screen.queryByText('Não foi possível carregar')).toBeNull();
 expect(screen.queryByText('Nenhuma atividade nesta semana.')).toBeNull();
 await waitFor(()=>expect(getChildWeek).toHaveBeenCalledTimes(4));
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
 expect(screen.getByText('Nenhuma atividade nesta semana.')).toBeTruthy();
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
