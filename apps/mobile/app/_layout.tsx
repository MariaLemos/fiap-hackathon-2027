import 'react-native-url-polyfill/auto';
import { useEffect, useRef, useState } from 'react';
import { Stack } from 'expo-router';
import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { UIProvider } from '@hackathon/ui';
import { FamilyAccessProvider,createTimerStore } from '@hackathon/presentation';
import { createFamilyAccessPort } from '@hackathon/infrastructure';
import { MobileNavigation } from '../navigation';
export default function RootLayout() {
  const instance = useRef<ReturnType<typeof createFamilyAccessPort> | null>(null);
  const [timerStore]=useState(()=>createTimerStore({getItem:SecureStore.getItemAsync,setItem:SecureStore.setItemAsync,removeItem:SecureStore.deleteItemAsync},'crescedia.timer.v1'));
  const [port, setPort] = useState<ReturnType<typeof createFamilyAccessPort> | null>(null);
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    if (!instance.current) instance.current = createFamilyAccessPort(
      process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { getItem: SecureStore.getItemAsync, setItem: SecureStore.setItemAsync, removeItem: SecureStore.deleteItemAsync },
    );
    setPort(instance.current);
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  return <UIProvider><MobileNavigation>
    <FamilyAccessProvider port={port} deviceLabel={Platform.OS === 'ios' ? 'iOS' : 'Android'} active={active} timerStore={timerStore}>
      <Stack screenOptions={{ headerShown: false }} />
    </FamilyAccessProvider>
  </MobileNavigation></UIProvider>;
}
