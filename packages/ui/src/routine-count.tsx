import { YStack,Text } from 'tamagui';
import { brand } from './tokens';
import { BrandText } from './brand-text';

export function RoutineCount({value,label,testID,tone='neutral'}:{value:number;label:string;testID:string;tone?:'neutral'|'support'|'reward'}){
 return <YStack testID={testID} flexGrow={1} flexBasis={128} minWidth={128} maxWidth="100%" backgroundColor={tone==='support'?brand.mint:tone==='reward'?brand.honey:brand.surface} borderRadius={16} padding={10} gap={4} borderWidth={1} borderColor={brand.border}>
  <BrandText title>{value}</BrandText><Text fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.ink}>{label}</Text>
 </YStack>;
}
