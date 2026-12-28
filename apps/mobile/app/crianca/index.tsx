import { MobileAccessRoute } from '../../access-route';
import { ChildScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><MobileAccessRoute route="child"><ChildScreen /></MobileAccessRoute></SafeAreaView>; }
