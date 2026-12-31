import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { UIProvider, brand,Button } from '@hackathon/ui';
import { HomeScreen,useAppNavigation } from '@hackathon/presentation';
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
 await render(<UIProvider><MobileNavigation><HomeScreen/></MobileNavigation></UIProvider>);
 for(const [label,href] of [['Sou responsável','/entrar'],['Sou criança','/parear']]){
  const link=screen.getByLabelText(label);
  expect(link).toHaveStyle({backgroundColor:brand.primary,minHeight:48,opacity:1,alignItems:'center',justifyContent:'center'});
  expect(link.props.accessibilityRole).toBe('link');
  expect(screen.getByText(label)).toHaveStyle({color:brand.surface});
  await fireEvent.press(link);
  expect(mockPush).toHaveBeenLastCalledWith(href);
 }
 expect(mockPush).toHaveBeenCalledTimes(2);
});


test('retorno do editor usa dismissTo da pilha conhecida, não replace/back genéricos',async()=>{
 function Fixture(){const nav=useAppNavigation();return <Button onPress={()=>nav.returnToWeek?.()}>Voltar a semana</Button>;}
 await render(<UIProvider><MobileNavigation><Fixture/></MobileNavigation></UIProvider>);
 await fireEvent.press(screen.getByRole('button',{name:'Voltar a semana'}));
 expect(mockDismissTo).toHaveBeenCalledTimes(1);
 expect(mockDismissTo).toHaveBeenCalledWith('/adulto/semana');
 expect(mockReplace).not.toHaveBeenCalled();expect(mockBack).not.toHaveBeenCalled();
});
