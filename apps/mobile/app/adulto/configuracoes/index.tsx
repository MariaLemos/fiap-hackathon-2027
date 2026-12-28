import { AccessRouteBoundary, SectionScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><AccessRouteBoundary route="guardian"><SectionScreen section="settings" /></AccessRouteBoundary></SafeAreaView>; }
