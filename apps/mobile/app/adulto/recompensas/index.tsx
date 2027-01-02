import { uuid } from 'expo';
import { MobileAccessRoute } from '../../../access-route';
import { GuardianRewardsScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page(){return <SafeAreaView style={{flex:1}}><MobileAccessRoute route="guardian"><GuardianRewardsScreen createOperationId={uuid.v4}/></MobileAccessRoute></SafeAreaView>;}
