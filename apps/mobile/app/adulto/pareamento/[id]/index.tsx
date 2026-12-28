import { AccessRouteBoundary, PairingAuthorizationScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SafeAreaView style={{ flex: 1 }}><AccessRouteBoundary route="guardian"><PairingAuthorizationScreen childId={id} /></AccessRouteBoundary></SafeAreaView>;
}
