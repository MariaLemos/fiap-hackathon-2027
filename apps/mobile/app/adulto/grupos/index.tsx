import { MobileAccessRoute } from '../../../access-route';
import { TaskGroupsScreen } from '@hackathon/presentation';
import { SafeAreaView } from 'react-native-safe-area-context';
export default function Page(){return <SafeAreaView style={{flex:1}}><MobileAccessRoute route="guardian"><TaskGroupsScreen/></MobileAccessRoute></SafeAreaView>;}
