import { Stack } from 'expo-router';
import { UIProvider } from '@hackathon/ui';
import { MobileNavigation } from '../navigation';
export default function RootLayout() {
  return <UIProvider><MobileNavigation><Stack screenOptions={{ headerShown: false }} /></MobileNavigation></UIProvider>;
}
