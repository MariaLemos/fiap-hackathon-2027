import { XStack,YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineAction } from './routine-action';
import { RoutineIconTile } from './routine-icon-tile';
import { RoutineText } from './routine-text';
import { useRoutineCompactScale } from './routine-responsive';

export function FamilyProfileRow({name,index,disabled,onOpen,avatarKey="star"}:{name:string;index:number;disabled:boolean;onOpen:()=>void;avatarKey?:string}){
 const large=useRoutineCompactScale();
 const identity=<XStack alignItems="center" gap={10} minWidth={0} flexShrink={1} testID={'family-profile-identity-'+index}>
  <RoutineIconTile name={avatarKey} size={40} fill={brand.iconLavender} color={brand.primary} testID={'family-profile-avatar-'+index}/>
  <YStack flexGrow={1} flexShrink={1} minWidth={0}><RoutineText bold size={16} testID={'family-profile-name-'+index}>{name}</RoutineText></YStack>
 </XStack>;
 // Keep the two stable Maestro fixture selectors literal; remaining profiles use the same indexed contract.
 const actionProps={kind:'primary' as const,label:'Acesso de '+name,display:'Acesso',onPress:onOpen,disabled};
 const action=index===0?<RoutineAction {...actionProps} testID="family-profile-access-0"/>:
  index===1?<RoutineAction {...actionProps} testID="family-profile-access-1"/>:
  <RoutineAction {...actionProps} testID={'family-profile-access-'+index}/>;
 return <YStack testID={'family-profile-row-'+index} backgroundColor={brand.surface} borderRadius={14} padding={12} gap={10} minWidth={0}>
  {large?<>{identity}{action}</>:<XStack minWidth={0} alignItems="center" flexWrap="wrap" gap={10}>
   <YStack flexGrow={1} flexShrink={1} flexBasis={120} minWidth={0}>{identity}</YStack>{action}
  </XStack>}
 </YStack>;
}
