import { Text,isWeb } from 'tamagui';
import { brand } from './tokens';

export function RoutineIcon({glyph}:{glyph:string}){
 return <Text {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no' as const})} fontSize={42} lineHeight={1.2} color={brand.ink}>{glyph}</Text>;
}
