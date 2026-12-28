import { MobileAccessRoute } from '../access-route';
import { HomeScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><MobileAccessRoute route="home"><HomeScreen /></MobileAccessRoute></SafeAreaView>; }
