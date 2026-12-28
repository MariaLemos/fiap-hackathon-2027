import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import { UIProvider } from '@hackathon/ui';
import { FoundationScreen } from '@hackathon/presentation';

test('a apresentação compartilhada exibe e confirma a interação nativa', async () => {
  await render(<UIProvider><FoundationScreen /></UIProvider>);
  expect(screen.getByText('Hackathon 2027')).toBeTruthy();
  expect(screen.getByText('Aguardando interação.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Testar interação'));
  expect(screen.getByText('Interação confirmada.')).toBeTruthy();
  expect(screen.queryByText('Aguardando interação.')).toBeNull();
});

test.each([
  ['available', 'Backend local ou de demonstração respondeu.'],
  ['unavailable', 'Backend indisponível. Tente novamente.'],
  ['config-unavailable', 'Configuração do backend indisponível.'],
])('exibe resultado do adaptador (%s) sem mostrar detalhes internos', async (result, label) => {
  const probe = jest.fn().mockResolvedValue(result);
  await render(<UIProvider><FoundationScreen probeBackend={probe} /></UIProvider>);
  expect(screen.getByText('Conexão ainda não verificada.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Verificar conexão'));
  await waitFor(() => expect(screen.getByText(label)).toBeTruthy());
  expect(probe).toHaveBeenCalledTimes(1);
});
