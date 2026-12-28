import { MobileAccessRoute } from '../../../access-route';
import { SectionScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><MobileAccessRoute route="child"><SectionScreen section="rewards" /></MobileAccessRoute></SafeAreaView>; }
