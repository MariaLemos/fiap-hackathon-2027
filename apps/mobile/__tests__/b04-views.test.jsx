import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { GuardianAccessView, GuardianConfirmationView, FamilyCreationView, FamilyOverviewView, PairingAuthorizationView, ChildPairingView, ChildSessionBlockedView, accessErrorMessage, useGuardianAccessForm, useFamilyCreationForm, useChildPairingForm } from '@hackathon/presentation';

const logo = <Text>CresceDia</Text>;
const field = (value = '', error) => ({ value, error, onChange: jest.fn(), onBlur: jest.fn() });
const wrap = children => <UIProvider>{children}</UIProvider>;

test('cadastro/login recebem campos, erro e callbacks sem inventar sucesso', async () => {
  const email = field('', 'Informe um e-mail válido.');
  const password = field('');
  const submit = jest.fn(), switchMode = jest.fn();
  const props = { logo, email, password, onSubmit: submit, onSwitchMode: switchMode };
  const rendered = await render(wrap(<GuardianAccessView {...props} mode="signup" errorCode="unavailable" />));
  expect(screen.getByText('Informe um e-mail válido.')).toBeTruthy();
  expect(screen.getByText(accessErrorMessage('unavailable'))).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'fixture@example.test');
  expect(email.onChange).toHaveBeenCalledWith('fixture@example.test');
  expect(screen.getByLabelText('Senha').props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByText('Criar conta'));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Confirme seu e-mail')).toBeNull();
  await rendered.rerender(wrap(<GuardianAccessView {...props} mode="login" pending />));
  expect(screen.getByText('Aguarde um momento…')).toBeTruthy();
  expect(screen.getByLabelText('Senha').props.editable).toBe(false);
  await fireEvent.press(screen.getByText('Aguarde…'));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Criar conta')).toBeNull();
  await rendered.rerender(wrap(<GuardianConfirmationView logo={logo} onBackToLogin={switchMode} />));
  expect(screen.getByText('Confirme seu e-mail')).toBeTruthy();
  await fireEvent.press(screen.getByText('Voltar para entrar'));
  expect(switchMode).toHaveBeenCalledTimes(1);
});

test('criação da família pede fuso editável e não adivinha dados', async () => {
  const timezone = field('America/Sao_Paulo');
  const submit = jest.fn();
  await render(wrap(<FamilyCreationView logo={logo} name={field('Família exemplo')}
    guardianName={field('Responsável exemplo')} timezone={timezone} onSubmit={submit} onSignOut={jest.fn()} />));
  await fireEvent.changeText(screen.getByLabelText('Fuso horário da família'), 'America/Recife');
  expect(timezone.onChange).toHaveBeenCalledWith('America/Recife');
  await fireEvent.press(screen.getByText('Criar família'));
  expect(submit).toHaveBeenCalledTimes(1);
});

test('lista vários filhos e solicita o perfil correto, cadastro só envia callback', async () => {
  const open = jest.fn(), submit = jest.fn(), settings=jest.fn(), signOut=jest.fn();
  function Fixture({familyName='Família exemplo'}){
    const [expanded,setExpanded]=React.useState(false),[name,setName]=React.useState('');
    return <FamilyOverviewView logo={logo} familyName={familyName} guardianName="Responsável exemplo"
      children={[{id:'fixture-a',displayName:'Criança A'},{id:'fixture-b',displayName:'Criança B'}]}
      childName={{value:name,onChange:setName}} onSubmit={submit} onOpenPairing={open} onSignOut={signOut} onSettings={settings}
      childFormOpen={expanded} onOpenChildForm={()=>setExpanded(true)} onCancelChildForm={()=>{setName('');setExpanded(false);}}/>;
  }
  const rendered=await render(wrap(<Fixture/>));
  expect(screen.getByTestId('family-overview-title')).toHaveTextContent('Família exemplo');
  await rendered.rerender(wrap(<Fixture familyName="silva e Souza"/>));
  expect(screen.getByTestId('family-overview-title')).toHaveTextContent('Família Silva e Souza');
  await rendered.rerender(wrap(<Fixture familyName="família Almeida"/>));
  expect(screen.getByTestId('family-overview-title')).toHaveTextContent('Família Almeida');
  await fireEvent.press(screen.getByRole('button',{name:'Acesso de Criança B'}));
  expect(open).toHaveBeenCalledWith('fixture-b');
  expect(screen.queryByLabelText('Nome da criança')).toBeNull();
  await fireEvent.press(screen.getByText('Adicionar criança'));
  expect(screen.getByTestId('family-child-dialog')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'Configurações'})).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Nome da criança'),'Rascunho de teste');
  await fireEvent.press(screen.getByText('Cancelar'));
  expect(screen.queryByLabelText('Nome da criança')).toBeNull();expect(submit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Adicionar criança'));
  expect(screen.getByLabelText('Nome da criança').props.value).toBe('');
  await fireEvent.changeText(screen.getByLabelText('Nome da criança'),'Criança C');
  await fireEvent.press(screen.getByText('Cadastrar criança'));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('family-child-dialog')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button',{name:'Cancelar'}));
  expect(screen.queryByRole('button',{name:'Acesso de Criança C'})).toBeNull();
  await fireEvent.press(screen.getByRole('button',{name:'Configurações'}));expect(settings).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button',{name:'Sair da conta'}));expect(signOut).toHaveBeenCalledTimes(1);
});

test('responsável recebe código do servidor e confirma revogação explicitamente', async () => {
  const generate = jest.fn(), select = jest.fn(), confirm = jest.fn(), cancelCode = jest.fn();
  const props = { logo, childName: 'Criança A', devices: [
    { id: 'fixture-device', label: 'Aparelho exemplo', createdAtLabel: '27/12/2026', revokedAtLabel: null },
    { id: 'fixture-revoked', label: 'Aparelho antigo', createdAtLabel: '26/12/2026', revokedAtLabel: '27/12/2026' },
  ], onGenerate: generate, onRevokeCode: cancelCode, onSelectDevice: select, onConfirmRevocation: confirm,
    onCancelRevocation: jest.fn(), onBack: jest.fn() };
  const rendered = await render(wrap(<PairingAuthorizationView {...props} />));
  await fireEvent.press(screen.getByText('Gerar código'));
  expect(generate).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('FIXTURE-ONLY')).toBeNull();
  await fireEvent.press(screen.getByText('Revogar acesso de Aparelho exemplo'));
  expect(select).toHaveBeenCalledWith('fixture-device');
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.queryByText('Revogar acesso de Aparelho antigo')).toBeNull();
  await rendered.rerender(wrap(<PairingAuthorizationView {...props}
    code={{ id: 'fixture-code', code: 'FIXTURE-ONLY', expiresAtLabel: '27/12/2026 20:00' }}
    selectedAccessId="fixture-device" />));
  expect(screen.getByText('FIXTURE-ONLY')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cancelar código'));
  expect(cancelCode).toHaveBeenCalledWith('fixture-code');
  await fireEvent.press(screen.getByText('Confirmar revogação'));
  expect(confirm).toHaveBeenCalledWith('fixture-device');
});

test('criança só envia código e recebe orientação segura após revogação', async () => {
  const code = field('');
  const submit = jest.fn(), pairAgain = jest.fn();
  const rendered = await render(wrap(<ChildPairingView logo={logo} code={code} onSubmit={submit} errorCode="invalid_code" />));
  expect(screen.getByText(accessErrorMessage('invalid_code'))).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Código de acesso'), 'FIXTURE');
  expect(code.onChange).toHaveBeenCalledWith('FIXTURE');
  await fireEvent.press(screen.getByText('Entrar no meu perfil'));
  expect(submit).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText('E-mail')).toBeNull();
  expect(screen.queryByLabelText('Senha')).toBeNull();
  expect(screen.queryByText('Criar família')).toBeNull();
  await rendered.rerender(wrap(<ChildSessionBlockedView logo={logo} reason="revoked" onPairAgain={pairAgain} />));
  expect(screen.getByText('O acesso deste aparelho terminou')).toBeTruthy();
  expect(screen.queryByText('Meu dia')).toBeNull();
  expect(screen.queryByText('Sou responsável')).toBeNull();
  await fireEvent.press(screen.getByText('Informar novo código'));
  expect(pairAgain).toHaveBeenCalledTimes(1);
});

test('RHF valida campos e não repete envio pendente nem inventa sucesso após erro', async () => {
  let resolve;
  const execute = jest.fn(() => new Promise(r => { resolve = r; }));
  const onSuccess = jest.fn();
  function Harness() {
    const form = useGuardianAccessForm({ execute, onSuccess });
    return <GuardianAccessView logo={logo} mode="signup" {...form} onSwitchMode={() => {}} />;
  }
  await render(wrap(<Harness />));
  await fireEvent.press(screen.getByText('Criar conta'));
  expect(await screen.findByText('Informe um e-mail válido.')).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'fixture@example.test');
  await fireEvent.changeText(screen.getByLabelText('Senha'), 'fixture-password');
  await fireEvent.press(screen.getByText('Criar conta'));
  expect(await screen.findByText('Aguarde…')).toBeTruthy();
  await fireEvent.press(screen.getByText('Aguarde…'));
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute).toHaveBeenCalledWith({email:'fixture@example.test',password:'fixture-password'});
  await act(async () => { resolve({ok:false,error:'unavailable'}); });
  expect(await screen.findByText(accessErrorMessage('unavailable'))).toBeTruthy();
  expect(onSuccess).not.toHaveBeenCalled();
  expect(screen.queryByText('Confirme seu e-mail')).toBeNull();
});

test('formulário de família usa fuso sugerido editável e envia apenas valores válidos', async () => {
  const execute = jest.fn(async () => ({ok:true,data:{kind:'guardian'}}));
  const onSuccess=jest.fn();
  function Harness() {
    return <FamilyCreationView logo={logo} {...useFamilyCreationForm({execute,onSuccess})} onSignOut={() => {}} />;
  }
  await render(wrap(<Harness />));
  expect(screen.getByLabelText('Fuso horário da família').props.value).toBe('America/Sao_Paulo');
  await fireEvent.press(screen.getByText('Criar família'));
  expect(await screen.findByText('Informe o nome da família.')).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Nome da família'), '  Família exemplo  ');
  await fireEvent.changeText(screen.getByLabelText('Seu nome'), 'Responsável exemplo');
  await fireEvent.changeText(screen.getByLabelText('Fuso horário da família'), 'America/Recife');
  await fireEvent.press(screen.getByText('Criar família'));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({kind:'guardian'}));
  expect(execute).toHaveBeenCalledWith({name:'Família exemplo',guardianName:'Responsável exemplo',timezone:'America/Recife'});
});

test('código infantil não adivinha formato: servidor recebe tentativa e retorna erro específico', async () => {
  const execute = jest.fn(async () => ({ok:false,error:'invalid_code'}));
  const onSuccess=jest.fn();
  function Harness() {
    return <ChildPairingView logo={logo} {...useChildPairingForm({execute,onSuccess})} />;
  }
  await render(wrap(<Harness />));
  await fireEvent.press(screen.getByText('Entrar no meu perfil'));
  expect(await screen.findByText('Informe o código de acesso.')).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Código de acesso'), 'fixture?');
  await fireEvent(screen.getByLabelText('Código de acesso'), 'submitEditing', {nativeEvent:{text:'fixture?'}});
  expect(await screen.findByText(accessErrorMessage('invalid_code'))).toBeTruthy();
  expect(execute).toHaveBeenCalledWith({code:'fixture?'});
  expect(onSuccess).not.toHaveBeenCalled();
});

test('lista vazia oferece atualização real de aparelhos sem perder o código apresentado', async () => {
  const refresh=jest.fn(), select=jest.fn(), confirm=jest.fn(), noop=()=>{};
  const code={id:'fixture-code',code:'12345678',expiresAtLabel:'20:00'};
  const props={logo,childName:'Criança exemplo',code,onGenerate:noop,onRevokeCode:noop,onSelectDevice:select,
    onConfirmRevocation:confirm,onCancelRevocation:noop,onBack:noop,onRefreshDevices:refresh};
  const rendered=await render(wrap(<PairingAuthorizationView {...props} devices={[]} />));
  expect(screen.getByText('Nenhum aparelho vinculado.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Atualizar aparelhos'));
  expect(refresh).toHaveBeenCalledTimes(1);
  await rendered.rerender(wrap(<PairingAuthorizationView {...props} devices={[]} devicesRefreshing />));
  expect(screen.getByText('Buscando alterações nos aparelhos…')).toBeTruthy();
  expect(screen.getByText('12345678')).toBeTruthy();
  const devices=[{id:'fixture-new',label:'Aparelho recém-vinculado',createdAtLabel:'20:00',revokedAtLabel:null}];
  await rendered.rerender(wrap(<PairingAuthorizationView {...props} devices={devices} />));
  await fireEvent.press(screen.getByText('Revogar acesso de Aparelho recém-vinculado'));
  expect(select).toHaveBeenCalledWith('fixture-new');
  expect(screen.getByText('12345678')).toBeTruthy();
  await rendered.rerender(wrap(<PairingAuthorizationView {...props} devices={devices} selectedAccessId="fixture-new" />));
  await fireEvent.press(screen.getByText('Confirmar revogação'));
  expect(confirm).toHaveBeenCalledWith('fixture-new');
});
