import React from 'react';
import { Text } from 'react-native';
import { render, screen, waitFor, act } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FamilyAccessProvider, AccessRouteBoundary, GuardianEntryScreen, accessDestination, NavigationProvider, useFamilyAccess, isFreshAuthorization } from '@hackathon/presentation';
const guardian = {kind:'guardian',profile:{id:'fixture-guardian',displayName:'Responsável exemplo'},families:[]};
const child = {kind:'child',profile:{id:'fixture-child',displayName:'Criança exemplo',avatarKey:null},family:{id:'fixture-family',name:'Exemplo'}};
test('matriz de proteção: sessão infantil não entra em nenhuma rota administrativa, e bootstrap é estrito', () => {
  expect(accessDestination('guardian', child)).toBe('/crianca');
  expect(accessDestination('family', child)).toBe('/crianca');
  expect(accessDestination('guardian-entry', child)).toBe('/crianca');
  expect(accessDestination('child', guardian)).toBe('/adulto/familia');
  expect(accessDestination('guardian',{kind:'unbound-guardian'})).toBe('/adulto/familia');
  expect(accessDestination('family',{kind:'unbound-guardian'})).toBeNull();
  expect(accessDestination('child',{kind:'unpaired-child'})).toBe('/parear');
  expect(accessDestination('child',{kind:'revoked'})).toBe('/parear');
  expect(accessDestination('guardian',{kind:'signed-out'})).toBe('/entrar');
});
test('troca de identidade retira imediatamente tela protegida e não aceita resposta anterior', async () => {
  let notify, resolve;
  const port = {
    subscribeIdentityChange: listener => { notify=listener; return () => {}; },
    getContext: jest.fn().mockResolvedValueOnce({ok:true,data:guardian}).mockImplementation(() => new Promise(r => { resolve=r; })),
  };
  const navigation = { logo:<Text>CresceDia</Text>, push:jest.fn(), replace:jest.fn(), back:jest.fn(), Link:({children})=>children };
  await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture">
    <AccessRouteBoundary route="guardian"><Text>Dados protegidos do responsável</Text></AccessRouteBoundary>
  </FamilyAccessProvider></NavigationProvider></UIProvider>);
  expect(await screen.findByText('Dados protegidos do responsável')).toBeTruthy();
  await act(async () => { notify(); });
  await waitFor(() => expect(screen.queryByText('Dados protegidos do responsável')).toBeNull());
  expect(await screen.findByText('Carregando…')).toBeTruthy();
  await waitFor(() => expect(typeof resolve).toBe('function'));
  await act(async () => {resolve({ok:true,data:child});});
  await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/crianca'));
  expect(screen.queryByText('Dados protegidos do responsável')).toBeNull();
});

test('retorno ao primeiro plano revalida e rejeita sessão revogada antes de revelar dados', async () => {
  let current=child, release;
  const port={subscribeIdentityChange:()=>()=>{},getContext:jest.fn(()=>Promise.resolve({ok:true,data:current}))};
  const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
  function App({active}) {
    return <UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture" active={active}>
      <AccessRouteBoundary route="child"><Text>Dados privados da criança</Text></AccessRouteBoundary>
    </FamilyAccessProvider></NavigationProvider></UIProvider>;
  }
  const rendered=await render(<App active />);
  expect(await screen.findByText('Dados privados da criança')).toBeTruthy();
  await rendered.rerender(<App active={false} />);
  expect(screen.queryByText('Dados privados da criança')).toBeNull();
  current={kind:'revoked'};
  port.getContext.mockImplementation(()=>new Promise(r=>{release=r;}));
  await rendered.rerender(<App active />);
  expect(screen.queryByText('Dados privados da criança')).toBeNull();
  await waitFor(()=>expect(typeof release).toBe('function'));
  await act(async()=>{release({ok:true,data:current});});
  await waitFor(()=>expect(navigation.replace).toHaveBeenCalledWith('/parear'));
  expect(screen.queryByText('Dados privados da criança')).toBeNull();
});

test('rota fora de foco nunca redireciona a rota atual; tentativa administrativa focada é negada', async () => {
  const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:child})};
  const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
  const view = (focused, isCurrent) => <UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture">
    <AccessRouteBoundary route="guardian" focused={focused} isCurrent={isCurrent}><Text>Dados do adulto não permitidos</Text></AccessRouteBoundary>
    <AccessRouteBoundary route="child"><Text>Perfil infantil verificado</Text></AccessRouteBoundary>
  </FamilyAccessProvider></NavigationProvider></UIProvider>;
  const rendered=await render(view(false,()=>false));
  expect(await screen.findByText('Perfil infantil verificado')).toBeTruthy();
  expect(screen.queryByText('Dados do adulto não permitidos')).toBeNull();
  expect(navigation.replace).not.toHaveBeenCalled();
  // A stale focus render must still consult the platform's current focus.
  await rendered.rerender(view(true,()=>false));
  expect(navigation.replace).not.toHaveBeenCalled();
  await rendered.rerender(view(true,()=>true));
  await waitFor(()=>expect(navigation.replace).toHaveBeenCalledWith('/crianca'));
  expect(screen.queryByText('Dados do adulto não permitidos')).toBeNull();
});

test('foco imperativo atrasado não deixa entrada pública autorizada em branco', async () => {
  const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'signed-out'}})};
  const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
  const view=(focused,isCurrent)=><UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture">
    <AccessRouteBoundary route="guardian-entry" focused={focused} isCurrent={isCurrent}><GuardianEntryScreen mode="login" /></AccessRouteBoundary>
  </FamilyAccessProvider></NavigationProvider></UIProvider>;
  const rendered=await render(view(false,()=>false));
  expect(await screen.findByText('Bem-vindo de volta')).toBeTruthy();
  await rendered.rerender(view(true,()=>false));
  expect(screen.getByText('Bem-vindo de volta')).toBeTruthy();
  expect(screen.getByLabelText('E-mail')).toBeTruthy();
  expect(navigation.replace).not.toHaveBeenCalled();
  await rendered.rerender(view(true,()=>true));
  expect(screen.getByLabelText('Senha')).toBeTruthy();
  expect(navigation.replace).not.toHaveBeenCalled();
});

test('Mobile em primeiro plano recupera contexto inicialmente indisponível sem revelar dados antes da verificação', async () => {
  const port={subscribeIdentityChange:()=>()=>{},getContext:jest.fn()
    .mockResolvedValueOnce({ok:false,error:'unavailable'}).mockResolvedValue({ok:true,data:child})};
  const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
  await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Android">
    <AccessRouteBoundary route="child"><Text>Perfil infantil recuperado</Text></AccessRouteBoundary>
  </FamilyAccessProvider></NavigationProvider></UIProvider>);
  expect(await screen.findByText('Não foi possível verificar o acesso com segurança.')).toBeTruthy();
  expect(screen.queryByText('Perfil infantil recuperado')).toBeNull();
  expect(await screen.findByText('Perfil infantil recuperado',{}, {timeout:5000})).toBeTruthy();
  expect(port.getContext).toHaveBeenCalledTimes(2);
});

test('autorização mede início da requisição e identifica respostas anteriores à cerca de revalidação', async () => {
  let currentTime=1800000000000, release, scope;
  const time=jest.spyOn(Date,'now').mockImplementation(()=>currentTime);
  const port={subscribeIdentityChange:()=>()=>{},getContext:jest.fn(()=>new Promise(resolve=>{release=resolve;}))};
  function Probe(){scope=useFamilyAccess();return <Text>{scope.state.status}</Text>;}
  try {
    await render(<UIProvider><FamilyAccessProvider port={port} deviceLabel="Fixture"><Probe/></FamilyAccessProvider></UIProvider>);
    await waitFor(()=>expect(typeof release).toBe('function'));
    const start=currentTime, firstAttempt=scope.latestVerificationAttempt();
    currentTime+=6000;
    await act(async()=>{release({ok:true,data:child});});
    await screen.findByText('ready');
    expect(scope.verifiedAt).toBe(start);
    expect(currentTime-scope.verifiedAt).toBe(6000);
    expect(scope.verifiedAttempt).toBe(firstAttempt);
    const oldRelease=release;
    await act(async()=>{void scope.refresh();});
    await waitFor(()=>expect(release).not.toBe(oldRelease));
    const fence=scope.latestVerificationAttempt();
    expect(fence).toBeGreaterThan(firstAttempt);
    expect(scope.verifiedAttempt).toBe(firstAttempt);
    await act(async()=>{release({ok:true,data:child});});
    await waitFor(()=>expect(scope.verifiedAttempt).toBe(fence));
  } finally { time.mockRestore(); }
});

test('revalidação de retorno cancela contexto inicial sem cache e exige tentativa posterior mesmo em retornos repetidos', async () => {
  const pending=[];
  let scope;
  const port={subscribeIdentityChange:()=>()=>{},getContext:jest.fn(()=>new Promise(resolve=>pending.push(resolve)))};
  function Probe(){scope=useFamilyAccess();return <Text>{scope.state.status==='ready'?scope.state.context.kind:scope.state.status}</Text>;}
  await render(<UIProvider><FamilyAccessProvider port={port} deviceLabel="Navegador"><Probe/></FamilyAccessProvider></UIProvider>);
  await waitFor(()=>expect(pending).toHaveLength(1));
  const firstFence=scope.latestVerificationAttempt();
  expect(screen.getByText('checking')).toBeTruthy();
  await act(async()=>{void scope.refreshForeground();});
  await waitFor(()=>expect(pending).toHaveLength(2));
  const secondFence=scope.latestVerificationAttempt();
  expect(secondFence).toBeGreaterThan(firstFence);
  // A second hide/return while still checking must not deduplicate attempt 2.
  await act(async()=>{void scope.refreshForeground();});
  await waitFor(()=>expect(pending).toHaveLength(3));
  await act(async()=>{
    pending[0]({ok:true,data:guardian});
    pending[1]({ok:true,data:child});
  });
  expect(screen.getByText('checking')).toBeTruthy();
  expect(screen.queryByText('guardian')).toBeNull();
  expect(screen.queryByText('child')).toBeNull();
  expect(scope.verifiedAttempt).toBe(0);
  await act(async()=>{pending[2]({ok:true,data:{kind:'revoked'}});});
  expect(await screen.findByText('revoked')).toBeTruthy();
  expect(scope.verifiedAttempt).toBeGreaterThan(secondFence);
});

test('freshness considera trânsito, render e relógio retrocedido',()=>{
  const start=1800000000000;
  expect(isFreshAuthorization(start,start,start)).toBe(true);
  expect(isFreshAuthorization(start,start+4999,start+4999)).toBe(true);
  expect(isFreshAuthorization(start,start+5000,start+5000)).toBe(false);
  expect(isFreshAuthorization(start,start+10,start+5000)).toBe(false);
  expect(isFreshAuthorization(start,start-1,start+1)).toBe(false);
  expect(isFreshAuthorization(start,start+10,start+9)).toBe(false);
});
test('Web não estabelece contexto privado inicial vencido nem substitui identidade mantida por resposta vencida',async()=>{
  let currentTime=1800000000000,scope;
  const responses=[];
  const time=jest.spyOn(Date,'now').mockImplementation(()=>currentTime);
  const port={subscribeIdentityChange:()=>()=>{},getContext:jest.fn(()=>new Promise(resolve=>responses.push(resolve)))};
  function Probe(){scope=useFamilyAccess();return <Text>{scope.state.status==='ready'?scope.state.context.kind:scope.state.status}</Text>;}
  try{
    await render(<UIProvider><FamilyAccessProvider port={port} deviceLabel="Fixture" enforceAuthorizationFreshness><Probe/></FamilyAccessProvider></UIProvider>);
    await waitFor(()=>expect(responses).toHaveLength(1));
    currentTime+=5300;
    await act(async()=>{responses[0]({ok:true,data:child});});
    expect(await screen.findByText('error')).toBeTruthy();
    expect(screen.queryByText('child')).toBeNull();
    expect(scope.verifiedReceivedAt-scope.verifiedAt).toBe(5300);
    await act(async()=>{void scope.refreshForeground();});
    await waitFor(()=>expect(responses).toHaveLength(2));
    currentTime+=100;
    await act(async()=>{responses[1]({ok:true,data:child});});
    expect(await screen.findByText('child')).toBeTruthy();
    const accepted=scope.verifiedAttempt;
    await act(async()=>{void scope.refreshForeground();});
    await waitFor(()=>expect(responses).toHaveLength(3));
    currentTime+=5300;
    await act(async()=>{responses[2]({ok:true,data:guardian});});
    await waitFor(()=>expect(scope.verifiedAttempt).toBeGreaterThan(accepted));
    // Prior same-epoch context is kept solely so the Web guard can hide its
    // existing draft. The expired response's new authority is never published.
    expect(scope.state.context).toEqual(child);
    expect(screen.queryByText('guardian')).toBeNull();
    expect(isFreshAuthorization(scope.verifiedAt,scope.verifiedReceivedAt,currentTime)).toBe(false);
  }finally{time.mockRestore();}
});
