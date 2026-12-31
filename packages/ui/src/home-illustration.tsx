import { YStack,Text,isWeb } from 'tamagui';
import { brand } from './tokens';
import { RoutineGlyph } from './routine-glyph';
import type { HomeArea } from './home-area';

const decoration = isWeb ? {'aria-hidden': true as const} : {accessible: false, importantForAccessibility: 'no-hide-descendants' as const};


/** Original small shared illustration constructed with existing brand tokens and glyphs. */
export function HomeIllustration({area}:{area:HomeArea}){
 const guardian=area==='guardian';
 return <YStack testID={'home-art-'+area} position="relative" width={80} height={76} flexShrink={0} pointerEvents="none" {...decoration}>
  <YStack position="absolute" left={6} top={3} width={66} height={66} borderRadius={33} backgroundColor={guardian?brand.mint:brand.honey}/>
  <YStack position="absolute" left={14} top={13} width={48} height={48} borderRadius={15} backgroundColor={brand.surface} alignItems="center" justifyContent="center" style={{transform:[{rotate:guardian?'-8deg':'8deg'}]}}>
   <RoutineGlyph name={guardian?'calendar':'star'} color={brand.primary} size={30}/>
  </YStack>
  <YStack position="absolute" right={0} bottom={4} width={28} height={28} borderRadius={14} backgroundColor={brand.primary} alignItems="center" justifyContent="center">
   <RoutineGlyph name={guardian?'check':'book'} color={brand.surface} size={16}/>
  </YStack>
  <Text position="absolute" left={0} top={0} color={brand.primary} fontSize={17} lineHeight={1}>✦</Text>
  <YStack position="absolute" right={2} top={7} width={7} height={7} borderRadius={4} backgroundColor={guardian?brand.honey:brand.coral}/>
 </YStack>;
}
