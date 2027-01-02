import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { UIProvider, brand,Button } from '@hackathon/ui';
import { HomeScreen,useAppNavigation,FamilyAccessProvider,useFamilyAccess } from '@hackathon/presentation';
import { MobileNavigation } from '../navigation';

const mockPush=jest.fn(),mockDismissTo=jest.fn(),mockReplace=jest.fn(),mockBack=jest.fn();
// Retain the real Expo Router Slot (the style-merging boundary). Only the
// destination dispatch is substituted, not the native Pressable or its style.
jest.mock('expo-router',()=>{
 const React=require('react');
 const {Slot}=require('expo-router/build/ui/Slot');
 return {
  Link:({href,children})=>React.createElement(Slot,{onPress:()=>mockPush(href)},children),
  useRouter:()=>({push:mockPush,replace:mockReplace,back:mockBack,dismissTo:mockDismissTo,canGoBack:()=>true}),
 };
});

test('home preserves visible, full-height primary links through the actual Expo Slot',async()=>{
 await render(<UIProvider><MobileNavigation><FamilyAccessProvider port={null} deviceLabel="Fixture"><HomeScreen/></FamilyAccessProvider></MobileNavigation></UIProvider>);
 const logo=screen.getByRole('link',{name:'CresceDia, voltar à tela inicial'});
 expect(logo).toHaveProp('testID','brand-home-link');
 expect(logo).toHaveStyle({minHeight:48,minWidth:48,backgroundColor:'transparent'});
 await fireEvent.press(logo);expect(mockPush).toHaveBeenLastCalledWith('/');
 for(const [label,href] of [['Sou responsável','/entrar'],['Sou criança','/parear']]){
  const link=screen.getByLabelText(label);
  expect(link).toHaveStyle({backgroundColor:brand.primary,minHeight:48,opacity:1,alignItems:'center',justifyContent:'center'});
  expect(link.props.accessibilityRole).toBe('link');
  expect(screen.getByText(label)).toHaveStyle({color:brand.surface});
  await fireEvent.press(link);
  expect(mockPush).toHaveBeenLastCalledWith(href);
 }
 expect(mockPush).toHaveBeenCalledTimes(3);
});


test('retorno do editor usa dismissTo da pilha conhecida, não replace/back genéricos',async()=>{
 function Fixture(){const nav=useAppNavigation();return <Button onPress={()=>nav.returnToWeek?.()}>Voltar a semana</Button>;}
 await render(<UIProvider><MobileNavigation><Fixture/></MobileNavigation></UIProvider>);
 await fireEvent.press(screen.getByRole('button',{name:'Voltar a semana'}));
 expect(mockDismissTo).toHaveBeenCalledTimes(1);
 expect(mockDismissTo).toHaveBeenCalledWith('/adulto/semana');
 expect(mockReplace).not.toHaveBeenCalled();expect(mockBack).not.toHaveBeenCalled();
});

const logoProfile={id:'00000000-0000-4000-8000-000000000011',displayName:'Perfil exemplo',avatarKey:null};
const logoFamily={id:'00000000-0000-4000-8000-000000000012',name:'Família exemplo'};
test.each([
 [{kind:'signed-out'},'/'],
 [{kind:'unbound-guardian'},'/adulto/familia'],
 [{kind:'guardian',profile:logoProfile,families:[{...logoFamily,timezone:'America/Sao_Paulo',children:[]}]},'/adulto/familia'],
 [{kind:'child',profile:logoProfile,family:logoFamily},'/crianca'],
 [{kind:'revoked'},'/parear'],
])('logo retorna à área autorizada para %p',async(context,destination)=>{
 const port={subscribeIdentityChange:()=>()=>{},getContext:async()=>({ok:true,data:context})};
 function Fixture(){const {logo}=useAppNavigation(),{state}=useFamilyAccess();return <>{logo}<Text>{state.status}</Text></>;}
 await render(<UIProvider><MobileNavigation><FamilyAccessProvider port={port} deviceLabel="Fixture"><Fixture/></FamilyAccessProvider></MobileNavigation></UIProvider>);
 await screen.findByText('ready');
 const link=screen.getByRole('link',{name:'CresceDia, voltar à tela inicial'});
 expect(link).toHaveStyle({minHeight:48,minWidth:48,backgroundColor:'transparent'});
 await fireEvent.press(link);expect(mockPush).toHaveBeenLastCalledWith(destination);
});
