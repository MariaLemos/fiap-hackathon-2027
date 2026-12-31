import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { UIProvider, Feedback, brandFontBindingForPlatform } from '@hackathon/ui';
import { HomeScreen, ChildScreen, TaskDetailsScreen, NavigationProvider, FamilyAccessProvider, AccessRouteBoundary, routes } from '@hackathon/presentation';

const nav = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), Link: ({ label, to }) => <Text accessibilityRole="link" onPress={() => nav.push(to)}>{label}</Text>, logo: <Text>CresceDia</Text> };
const child = { kind:'child', profile:{id:'fixture-child',displayName:'Criança exemplo',avatarKey:null}, family:{id:'fixture-family',name:'Família exemplo'} };
const port = { getContext: async () => ({ok:true,data:child}), subscribeIdentityChange: () => () => {} };
const wrap = children => <UIProvider><NavigationProvider navigation={nav}><FamilyAccessProvider port={port} deviceLabel="Fixture"><AccessRouteBoundary route="child">{children}</AccessRouteBoundary></FamilyAccessProvider></NavigationProvider></UIProvider>;

test('a tela compartilhada emite navegação tipada e retorno explícito', async () => {
  const rendered = await render(wrap(<ChildScreen />));
  expect(await screen.findByText('Olá, Criança exemplo!')).toBeTruthy();
  const agenda = screen.getByRole('link', { name: 'Ver agenda' });
  await fireEvent.press(agenda);
  expect(nav.push).toHaveBeenCalledWith('/crianca/agenda');
  expect(screen.queryByText('Ver atividade de exemplo')).toBeNull();
  expect(routes.task('fixture-id')).toBe('/crianca/tarefas/fixture-id');
  await rendered.rerender(wrap(<TaskDetailsScreen id="fixture-id" />));
  expect(await screen.findByText('Não foi possível carregar')).toBeTruthy();
  await fireEvent.press(screen.getByText('Voltar para Meu dia'));
  expect(nav.replace).toHaveBeenCalledWith('/crianca');
  expect(() => routes.task('../admin')).toThrow('Identificador inválido');
});
test('feedback não depende de cor e oferece recuperação', async () => {
  const retry = jest.fn();
  await render(<UIProvider><Feedback state="error" retry={retry} /></UIProvider>);
  expect(screen.getByText('Não foi possível carregar')).toBeTruthy();
  await fireEvent.press(screen.getByText('Tentar novamente'));
  expect(retry).toHaveBeenCalledTimes(1);
});

test.each([
  ['android', 'Manrope_400Regular', 'Manrope_400Regular', 'Manrope_700Bold'],
  ['ios', 'Manrope', 'Manrope-Regular', 'Manrope-Bold'],
])('resolve os nomes registrados dos pesos 400/700 no %s', (platform, family, regular, bold) => {
  const binding = brandFontBindingForPlatform(platform);
  expect(binding.family).toBe(family);
  expect(binding.face).toEqual({ 400: { normal: regular }, 700: { normal: bold } });
  expect(binding.face[400].normal).not.toBe(binding.face[700].normal);
});
test('na Web preserva Manrope CSS e não usa alias de arquivo nativo', () => {
  expect(brandFontBindingForPlatform('web')).toEqual({ family: 'Manrope, sans-serif', face: {} });
});

test('home compartilhada mantém acesso distinto, títulos e escolhas acessíveis',async()=>{
 await render(<UIProvider><NavigationProvider navigation={nav}><HomeScreen/></NavigationProvider></UIProvider>);
 expect(screen.getByText('Pequenos passos, grandes conquistas')).toBeTruthy();
 expect(screen.getByText('Para responsáveis')).toBeTruthy();expect(screen.getByText('Para crianças')).toBeTruthy();
 await fireEvent.press(screen.getByRole('link',{name:'Sou responsável'}));expect(nav.push).toHaveBeenLastCalledWith('/entrar');
 await fireEvent.press(screen.getByRole('link',{name:'Sou criança'}));expect(nav.push).toHaveBeenLastCalledWith('/parear');
});
