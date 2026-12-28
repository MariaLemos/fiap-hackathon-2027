import 'react-native-url-polyfill/auto';
import { FoundationScreen } from '@hackathon/presentation';
import { probeSupabase } from '@hackathon/infrastructure';
import { SafeAreaView } from 'react-native-safe-area-context';

function checkBackend() {
  return probeSupabase(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

export default function Index() {
  return (
    <SafeAreaView style={{ flex: 1 }}>
      <FoundationScreen probeBackend={checkBackend} />
    </SafeAreaView>
  );
}
