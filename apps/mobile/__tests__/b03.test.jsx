import React from 'react';
import { Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { UIProvider, Feedback, brandFontBindingForPlatform } from '@hackathon/ui';
import { ChildScreen, TaskDetailsScreen, NavigationProvider, routes } from '@hackathon/presentation';

const nav = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), Link: ({ label }) => <Text accessibilityRole="link">{label}</Text>, logo: <Text>CresceDia</Text> };
const wrap = children => <UIProvider><NavigationProvider navigation={nav}>{children}</NavigationProvider></UIProvider>;

test('a tela compartilhada emite navegação tipada e retorno explícito', async () => {
  const rendered = await render(wrap(<ChildScreen />));
  await fireEvent.press(screen.getByText('Ver atividade de exemplo'));
  expect(nav.push).toHaveBeenCalledWith('/crianca/tarefas/demo-1');
  expect(screen.getByRole('link', { name: 'Ver agenda' })).toBeTruthy();
  await rendered.rerender(wrap(<TaskDetailsScreen id="demo-1" />));
  expect(screen.getByText('Preparar o material escolar')).toBeTruthy();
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
