import React from 'react';
import { Text, Pressable } from 'react-native';
import { render,screen,fireEvent,waitFor,act } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,TaskDefinitionScreen,useFamilyAccess } from '@hackathon/presentation';
const familyId='00000000-0000-4000-8000-000000000001',childId='00000000-0000-4000-8000-000000000002';
test('responsável usa tela universal, valida formulário e solicita cadastro tipado',async()=>{
 const save=jest.fn(async()=>({ok:false,error:'unavailable'}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'guardian',profile:{id:'00000000-0000-4000-8000-000000000003',displayName:'Responsável'},families:[{id:familyId,name:'Família B06',timezone:'America/Sao_Paulo',children:[{id:childId,displayName:'Criança B06',avatarKey:null}]}]}}),
 listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:save};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian"><TaskDefinitionScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Informe o título.')).toBeTruthy();expect(save).not.toHaveBeenCalled();
 await fireEvent.changeText(screen.getByLabelText('Título'),'Preparar mochila');
 await fireEvent.press(screen.getByText('Criança B06'));
 expect(screen.getByRole('button',{name:'Selecionado: Criança B06',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByText('Dias da semana'));
 await fireEvent.press(screen.getByText('Seg'));
 expect(screen.getByRole('button',{name:'Selecionado: Seg',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Não foi possível concluir agora. Confira sua conexão e tente novamente.')).toBeTruthy();
 expect(save).toHaveBeenCalledTimes(1);
 expect(save.mock.calls[0][0].draft).toMatchObject({title:'Preparar mochila',childIds:[childId],recurrence:'weekly',weekdays:[1],points:0});
 await fireEvent.changeText(screen.getByLabelText('Data final (opcional)'), 'data inválida');
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Informe uma data válida AAAA-MM-DD.')).toBeTruthy();
 expect(save).toHaveBeenCalledTimes(1);
 await fireEvent.press(screen.getByText('Uma vez'));
 expect(screen.queryByLabelText('Data final (opcional)')).toBeNull();
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 expect(await screen.findByText('Não foi possível concluir agora. Confira sua conexão e tente novamente.')).toBeTruthy();
 await waitFor(()=>expect(save).toHaveBeenCalledTimes(2));
 expect(save.mock.calls[1][0].draft).toMatchObject({recurrence:'once',endsOn:null,weekdays:null});
});

function scopeLabel(context){return context.kind==='guardian'?`${context.kind}:${context.profile.id}:${context.families.map(f=>f.id).join(',')}`:context.kind;}
function RevalidateProbe(){
 const {refresh,state}=useFamilyAccess();
 const status=state.status==='ready'?scopeLabel(state.context):state.status==='error'?`error:${state.error}`:state.status;
 return <><Text testID="verified-test-scope">{status}</Text><Pressable accessibilityRole="button" onPress={refresh}><Text>Revalidar acesso de teste</Text></Pressable></>;
}
async function refreshAndVerify(value){
 await act(async()=>{await fireEvent.press(screen.getByRole('button',{name:'Revalidar acesso de teste'}));});
 const expected=value.ok?scopeLabel(value.data):`error:${value.error}`;
 await waitFor(()=>expect(screen.getByTestId('verified-test-scope')).toHaveTextContent(expected));
}
const guardianId='00000000-0000-4000-8000-000000000003';
const guardian=(id=guardianId,families=[{id:familyId,name:'Família B06',timezone:'America/Sao_Paulo',children:[{id:childId,displayName:'Criança B06',avatarKey:null}]}])=>({kind:'guardian',profile:{id,displayName:'Responsável'},families});
test('rascunho indisponível durante falha de acesso, volta somente após mesma identidade autorizada',async()=>{
 let response={ok:true,data:guardian()};
 const save=jest.fn(async input=>({ok:true,data:{...input.draft,id:'00000000-0000-4000-8000-000000000005',familyId:input.familyId}}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>response,listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:save};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><RevalidateProbe/><AccessRouteBoundary route="guardian"><TaskDefinitionScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 const revalidate=async value=>{response=value;await refreshAndVerify(value);};
 const enterDraft=async title=>{
  await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
  expect(screen.getByLabelText('Título').props.value).toBe('');
  await fireEvent.changeText(screen.getByLabelText('Título'),title);
  await fireEvent.press(screen.getByText('Criança B06'));
  await fireEvent.press(screen.getByText('Dias da semana'));
  await fireEvent.press(screen.getByText('Seg'));
 };
 await enterDraft('Rascunho privado');
 await revalidate({ok:false,error:'unavailable'});
 expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
 expect(screen.queryByLabelText('Título')).toBeNull();
 expect(screen.queryByText('Selecionado: Criança B06')).toBeNull();
 await revalidate({ok:true,data:guardian()});
 expect((await screen.findByLabelText('Título')).props.value).toBe('Rascunho privado');
 expect(screen.getByRole('button',{name:'Selecionado: Criança B06',selected:true})).toBeTruthy();
 expect(screen.getByRole('button',{name:'Selecionado: Seg',selected:true})).toBeTruthy();
 await fireEvent.press(screen.getByText('Cancelar'));
 await revalidate({ok:false,error:'unavailable'});
 expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
 await revalidate({ok:true,data:guardian()});
 await enterDraft('Salvar e limpar');
 await fireEvent.press(screen.getByText('Salvar tarefa'));
 await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
 expect(await screen.findByRole('button',{name:'Nova tarefa'})).toBeTruthy();
 await revalidate({ok:false,error:'unavailable'});
 expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
 await revalidate({ok:true,data:guardian()});
 await enterDraft('Não deve voltar após revogação');
 await revalidate({ok:true,data:{kind:'revoked'}});
 await waitFor(()=>expect(screen.queryByLabelText('Título')).toBeNull());
 await revalidate({ok:true,data:guardian()});
 await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
 expect(screen.getByLabelText('Título').props.value).toBe('');
 await fireEvent.changeText(screen.getByLabelText('Título'),'Não compartilhar com outro responsável');
 await revalidate({ok:true,data:guardian('00000000-0000-4000-8000-000000000004')});
 expect(screen.queryByLabelText('Título')).toBeNull();
 await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
 expect(screen.getByLabelText('Título').props.value).toBe('');
 await fireEvent.changeText(screen.getByLabelText('Título'),'Não compartilhar com outra família');
 await revalidate({ok:true,data:guardian('00000000-0000-4000-8000-000000000004',[])});
 expect(await screen.findByText('Escolha a família')).toBeTruthy();
 expect(screen.queryByLabelText('Título')).toBeNull();
 await revalidate({ok:true,data:guardian('00000000-0000-4000-8000-000000000004')});
 await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
 expect(screen.getByLabelText('Título').props.value).toBe('');
 expect(save).toHaveBeenCalledTimes(1);
});

test('edição recuperada consulta novamente o alvo e não restaura tarefa removida',async()=>{
 let response={ok:true,data:guardian()};
 const task={id:'00000000-0000-4000-8000-000000000005',familyId,title:'Título original',description:null,category:'routine',iconKey:'star',durationMinutes:null,points:3,confirmationMode:'guardian',recurrence:'once',startsOn:'2026-12-28',endsOn:null,weekdays:null,scheduledTime:null,dayPeriod:'morning',childIds:[childId],steps:[]};
 let tasks=[task];
 const list=jest.fn(async()=>({ok:true,data:tasks}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>response,listTaskDefinitions:list};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><RevalidateProbe/><AccessRouteBoundary route="guardian"><TaskDefinitionScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 const revalidate=async value=>{response=value;await refreshAndVerify(value);};
 await fireEvent.press(await screen.findByText('Editar Título original'));
 await fireEvent.changeText(screen.getByLabelText('Título'),'Título não salvo');
 const calls=list.mock.calls.length;
 await revalidate({ok:false,error:'unavailable'});
 expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
 await revalidate({ok:true,data:guardian()});
 expect((await screen.findByLabelText('Título')).props.value).toBe('Título não salvo');
 expect(list.mock.calls.length).toBeGreaterThan(calls);
 await revalidate({ok:false,error:'unavailable'});
 expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
 tasks=[];
 await revalidate({ok:true,data:guardian()});
 expect(await screen.findByText('A tarefa não está mais disponível.')).toBeTruthy();
 expect(screen.queryByLabelText('Título')).toBeNull();
 await fireEvent.press(screen.getByText('Cancelar'));
 expect(await screen.findByRole('button',{name:'Nova tarefa'})).toBeTruthy();
});

test('fuso do servidor ausente no ICU mantém editor aberto e exige data inicial manual',async()=>{
 const OriginalDateTimeFormat=Intl.DateTimeFormat;
 const formatter=jest.spyOn(Intl,'DateTimeFormat').mockImplementation((locales,options)=>{
  if(locales==='en-CA'&&options?.timeZone==='America/Sao_Paulo')throw new RangeError('Unsupported timezone in fixture runtime');
  return new OriginalDateTimeFormat(locales,options);
 });
 try{
  const save=jest.fn(async()=>({ok:false,error:'unavailable'}));
  const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:guardian()}),listTaskDefinitions:async()=>({ok:true,data:[]}),saveTaskDefinition:save};
  const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
  await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="guardian"><TaskDefinitionScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
  await fireEvent.press(await screen.findByRole('button',{name:'Nova tarefa'}));
  expect(formatter).toHaveBeenCalledWith('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
  expect(screen.getByLabelText('Data inicial').props.value).toBe('');
  expect(screen.getByText('AAAA-MM-DD no fuso da família. Se não for preenchida automaticamente, informe a data manualmente.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Título'),'Rotina com data manual');
  await fireEvent.press(screen.getByText('Criança B06'));
  await fireEvent.press(screen.getByText('Salvar tarefa'));
  expect(await screen.findByText('Informe uma data válida AAAA-MM-DD.')).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Data inicial'),'2027-01-03');
  await fireEvent.press(screen.getByText('Salvar tarefa'));
  await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
  expect(save.mock.calls[0][0].draft).toMatchObject({title:'Rotina com data manual',startsOn:'2027-01-03',childIds:[childId]});
 }finally{formatter.mockRestore();}
});
