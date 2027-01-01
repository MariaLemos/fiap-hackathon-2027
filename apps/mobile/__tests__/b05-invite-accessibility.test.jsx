import React from 'react';
import { Text } from 'react-native';
import { render,screen,fireEvent,waitFor,act } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FamilyAccessProvider,NavigationProvider,AccessRouteBoundary,GuardianInviteAcceptanceScreen } from '@hackathon/presentation';
test('aceite tem erros específicos, e convite inválido/expirado não fornece sucesso',async()=>{
 const accept=jest.fn(async()=>({ok:false,error:'invalid_code'}));
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:{kind:'signed-out'}}),listGuardianInvites:async()=>({ok:false,error:'forbidden'}),acceptGuardianInvite:accept};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="invite-entry"><GuardianInviteAcceptanceScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 await fireEvent.press(await screen.findByText('Confirmar aceite'));
 expect(await screen.findByText('Informe o código completo do convite.')).toBeTruthy();
 expect(accept).not.toHaveBeenCalled();
 await fireEvent.changeText(screen.getByLabelText('Seu nome'),'Responsável fictício');
 await fireEvent.changeText(screen.getByLabelText('Código do convite'),'0'.repeat(64));
 await fireEvent.press(screen.getByText('Confirmar aceite'));
 expect(await screen.findByText('Informe um e-mail válido.')).toBeTruthy();
 expect(screen.getByText('Informe uma senha de pelo menos 6 caracteres.')).toBeTruthy();
 expect(accept).not.toHaveBeenCalled();
 await fireEvent.changeText(screen.getByLabelText('E-mail do convite'),'fixture@example.test');
 await fireEvent.changeText(screen.getByLabelText('Senha'),'fixture-password');
 await fireEvent(screen.getByLabelText('Código do convite'),'submitEditing',{nativeEvent:{text:'0'.repeat(64)}});
 expect(await screen.findByText(/Não foi possível aceitar este convite/)).toBeTruthy();
 await waitFor(()=>expect(accept).toHaveBeenCalledTimes(1));
 expect(navigation.replace).not.toHaveBeenCalled();
 expect(screen.getByLabelText('Código do convite').props.accessibilityHint).toContain('Não foi possível aceitar este convite');
});

test.each([
 [{kind:'unbound-guardian',accountEmail:'fixture-verified@example.test'},'Conta conectada: fixture-verified@example.test'],
 [{kind:'unbound-guardian'},'Conta de responsável conectada (e-mail não verificado nesta tela)']
])('identifies only a verified own unbound account or offers a safe switch',async(context,label)=>{
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context}),listGuardianInvites:async()=>({ok:false,error:'forbidden'}),acceptGuardianInvite:jest.fn()};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="invite-entry"><GuardianInviteAcceptanceScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 expect(await screen.findByText(label)).toBeTruthy();
 expect(screen.getByText('Usar outra conta')).toBeTruthy();
 expect(screen.queryByLabelText('E-mail do convite')).toBeNull();
 if(!context.accountEmail)expect(screen.getByText('Se não puder identificar esta conta, use outra conta e entre com o e-mail do convite.')).toBeTruthy();
});
test('invite field error waits for access revalidation before being presented',async()=>{
 let listener=()=>{},checking=false,finishContext;
 const context={kind:'signed-out'};
 const getContext=jest.fn(()=>checking?new Promise(resolve=>{finishContext=resolve;}):Promise.resolve({ok:true,data:context}));
 const accept=jest.fn(async()=>{checking=true;listener();return {ok:false,error:'invalid_code'};});
 const port={subscribeIdentityChange:fn=>{listener=fn;return()=>{};},getContext,listGuardianInvites:async()=>({ok:false,error:'forbidden'}),acceptGuardianInvite:accept};
 const navigation={logo:<Text>CresceDia</Text>,push:jest.fn(),replace:jest.fn(),back:jest.fn(),Link:({children})=>children};
 await render(<UIProvider><NavigationProvider navigation={navigation}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="invite-entry"><GuardianInviteAcceptanceScreen/></AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>);
 await fireEvent.changeText(await screen.findByLabelText('E-mail do convite'),'fixture@example.test');
 await fireEvent.changeText(screen.getByLabelText('Senha'),'fixture-password');
 await fireEvent.changeText(screen.getByLabelText('Seu nome'),'Responsável fictício');
 await fireEvent.changeText(screen.getByLabelText('Código do convite'),'0'.repeat(64));
 await fireEvent.press(screen.getByText('Confirmar aceite'));
 await waitFor(()=>expect(finishContext).toBeDefined());
 expect(screen.queryByText(/Não foi possível aceitar este convite/)).toBeNull();
 await act(async()=>{checking=false;finishContext({ok:true,data:context});});
 expect(await screen.findByText(/Não foi possível aceitar este convite/)).toBeTruthy();
 expect(screen.getByLabelText('Código do convite').props.accessibilityHint).toContain('Não foi possível aceitar este convite');
});
