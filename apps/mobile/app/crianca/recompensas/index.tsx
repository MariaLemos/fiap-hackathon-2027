import { uuid } from 'expo';
import { MobileAccessRoute } from '../../../access-route';
import { ChildRewardsScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page() { return <SafeAreaView style={{ flex: 1 }}><MobileAccessRoute route="child"><ChildRewardsScreen createOperationId={uuid.v4} /></MobileAccessRoute></SafeAreaView>; }
