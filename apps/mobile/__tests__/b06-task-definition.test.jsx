import React from 'react';
import { Text } from 'react-native';
import { render,screen,fireEvent } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,TaskDefinitionScreen } from '@hackathon/presentation';
const familyId='00000000-0000-4000-8000-000000000001',childId='00000000-0000-4000-8000-000000000002';
test('responsável usa tela universal, valida formulário e solicita cadastro tipado',async()=>{
 const save=jest.fn(async()=>({ok:false,error:'unavailable'}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'guardian',profile:{id:'00000000-0000-4000-8000-000000000003',displayName:'Responsável'},families:[{id:familyId,name:'Família B06',timezone:'America/Sao_Paulo',children:[{id:childId,displayName:'Criança B06',avatarKey:null}]}]}}),
 listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:save};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian"><TaskDefinitionScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 await fireEvent.press(await screen.findByText('Nova tarefa'));
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Informe o título.')).toBeTruthy();expect(save).not.toHaveBeenCalled();
 await fireEvent.changeText(screen.getByLabelText('Título'),'Preparar mochila');
 await fireEvent.press(screen.getByText('Criança B06'));
 await fireEvent.press(screen.getByText('Dias da semana'));
 await fireEvent.press(screen.getByText('Seg'));
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Não foi possível concluir agora. Confira sua conexão e tente novamente.')).toBeTruthy();
 expect(save).toHaveBeenCalledTimes(1);
 expect(save.mock.calls[0][0].draft).toMatchObject({title:'Preparar mochila',childIds:[childId],recurrence:'weekly',weekdays:[1],points:0});
});
