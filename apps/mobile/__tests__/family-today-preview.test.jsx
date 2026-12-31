import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FamilyTodayPreview, FamilyAccessProvider, NavigationProvider, AccessRouteBoundary } from '@hackathon/presentation';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const children=[{id:id(2),displayName:'Criança A',avatarKey:null},{id:id(3),displayName:'Criança B',avatarKey:null}];
const family={id:id(1),name:'Família exemplo',timezone:'America/Sao_Paulo',children};
const guardian={kind:'guardian',profile:{id:id(4),displayName:'Guardião'},families:[family]};
const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({label})=><Text>{label}</Text>};
const wrap=(port,familyId=family.id)=><UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="family"><FamilyTodayPreview familyId={familyId}/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;
const week=(occurrences,localDate='2026-12-28')=>({localDate,timezone:family.timezone,weekStart:'2026-12-28',weekEnd:'2027-01-03',occurrences});
const task=(n,title,options={})=>({id:id(n),title,scheduledDate:'2026-12-28',scheduledTime:'08:00',dayPeriod:null,category:'school',iconKey:'book',status:'pending',...options});
const portFor=(getChildWeek,context=guardian)=>({subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context}),getMyDay:jest.fn(),getChildWeek});
test('prévia usa somente semana atual de cada perfil verificado, estado em andamento primeiro, até três tarefas de hoje',async()=>{
 const getChildWeek=jest.fn(async ({childId})=>({ok:true,data:week(childId===children[0].id?[
  task(5,'Leitura da manhã'),
  task(6,'Em execução',{scheduledTime:'19:00',status:'in_progress'}),
  task(7,'Amanhã',{scheduledDate:'2026-12-29'}),
  task(8,'Cancelada',{status:'cancelled'}),
  task(9,'Concluída',{status:'completed'}),
  task(10,'Aguardando',{status:'awaiting_approval'}),
 ]:[
  task(11,'Organizar mochila',{scheduledTime:null,dayPeriod:'afternoon',status:'returned'}),
  task(12,'Depois à noite',{scheduledTime:'20:00'}),
 ])}));
 await render(wrap(portFor(getChildWeek)));
 await screen.findByText('Mais 1 atividade pendente.');
 const preview=within(screen.getByTestId('family-today-preview'));
 const rows=preview.getAllByText(/Em execução|Leitura da manhã|Organizar mochila/);
 expect(rows.map(node=>node.props.children)).toEqual(['Em execução','Leitura da manhã','Organizar mochila']);
 expect(preview.getByText('Criança A · 19:00')).toBeTruthy();
 expect(preview.getByText('Criança B · Tarde')).toBeTruthy();
 expect(preview.getByText('Nova tentativa')).toBeTruthy();
 for(const title of ['Amanhã','Cancelada','Concluída','Aguardando','Depois à noite'])expect(preview.queryByText(title)).toBeNull();
 expect(getChildWeek.mock.calls.map(([input])=>input)).toEqual(children.map(child=>({familyId:family.id,childId:child.id,weekStart:undefined})));
});
test('falha parcial não apresenta rotina vazia; recuperação real consulta novamente',async()=>{
 let fail=true;
 const getChildWeek=jest.fn(async ({childId})=>childId===children[1].id&&fail?{ok:false,error:'unavailable'}:{ok:true,data:week(childId===children[0].id?[]:[task(13,'Tarefa recuperada')])});
 await render(wrap(portFor(getChildWeek)));
 expect(await screen.findByText('Não foi possível consultar toda a rotina de hoje.')).toBeTruthy();
 expect(screen.queryByText('Nenhuma atividade pendente para hoje.')).toBeNull();
 fail=false;
 await fireEvent.press(screen.getByRole('button',{name:'Atualizar rotina de hoje'}));
 expect(await screen.findByText('Tarefa recuperada')).toBeTruthy();
 await waitFor(()=>expect(screen.queryByText('Não foi possível consultar toda a rotina de hoje.')).toBeNull());
 expect(getChildWeek).toHaveBeenCalledTimes(4);
});
test('meia-noite entre respostas não mistura dias e não declara vazio',async()=>{
 const getChildWeek=jest.fn(async ({childId})=>({ok:true,data:childId===children[0].id?week([task(14,'Dia anterior')]):week([],'2026-12-29')}));
 await render(wrap(portFor(getChildWeek)));
 expect(await screen.findByText('Não foi possível consultar toda a rotina de hoje.')).toBeTruthy();
 expect(screen.queryByText('Dia anterior')).toBeNull();
 expect(screen.queryByText('Nenhuma atividade pendente para hoje.')).toBeNull();
});
test('lista realmente vazia é distinta e família não autorizada nunca dispara consulta',async()=>{
 const read=jest.fn(async()=>({ok:true,data:week([])}));
 const result=await render(wrap(portFor(read)));
 expect(await screen.findByText('Nenhuma atividade pendente para hoje.')).toBeTruthy();
 expect(read).toHaveBeenCalledTimes(2);
 await result.rerender(wrap(portFor(read),id(99)));
 await waitFor(()=>expect(screen.queryByTestId('family-today-preview')).toBeNull());
 expect(read).toHaveBeenCalledTimes(2);
});
