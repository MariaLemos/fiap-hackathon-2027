import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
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
