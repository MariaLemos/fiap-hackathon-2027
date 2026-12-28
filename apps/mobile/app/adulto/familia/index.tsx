import { AccessRouteBoundary, FamilyAccessScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><AccessRouteBoundary route="family"><FamilyAccessScreen /></AccessRouteBoundary></SafeAreaView>; }
