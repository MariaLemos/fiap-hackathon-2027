import { Stack } from 'expo-router';
import { UIProvider } from '@hackathon/ui';

export default function RootLayout() {
  return (
    <UIProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </UIProvider>
  );
}
