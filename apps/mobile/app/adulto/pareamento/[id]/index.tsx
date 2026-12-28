import { MobileAccessRoute } from '../../../../access-route';
import { PairingAuthorizationScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SafeAreaView style={{ flex: 1 }}><MobileAccessRoute route="guardian"><PairingAuthorizationScreen childId={id} /></MobileAccessRoute></SafeAreaView>;
}
