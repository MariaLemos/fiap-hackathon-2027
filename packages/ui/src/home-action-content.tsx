import { XStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineText } from './routine-text';
import { RoutineGlyph } from './routine-glyph';

/** Contents of a real navigation link, styled as the primary choice button. */
export function HomeActionContent({label}:{label:string}){
 return <XStack gap={10} alignItems="center" justifyContent="center" minWidth={0} flexShrink={1}>
  <RoutineText bold size={16} color={brand.surface} center>{label}</RoutineText>
  <RoutineGlyph name="right" color={brand.surface} size={18}/>
 </XStack>;
}
