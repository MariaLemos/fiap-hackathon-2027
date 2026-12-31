import { Button as TamaguiButton,Text,XStack,YStack,isWeb } from 'tamagui';
import { brand,routineTone } from './tokens';
import { RoutineGlyph } from './routine-glyph';
import { RoutineIconTile } from './routine-icon-tile';
import { buttonInteraction } from './button-interaction';

/** A field-like button which discloses inline choices; not an action-button variant. */
export function DisclosureField({label,value,detail,icon,expanded,onPress,disabled=false,testID,focusRef,bare=false}:{label:string;value:string;detail?:string;icon?:string;expanded:boolean;onPress:()=>void;disabled?:boolean;testID?:string;focusRef?:(instance:unknown)=>void;bare?:boolean}){
 return <TamaguiButton testID={testID} ref={focusRef} onPress={onPress} disabled={disabled}
  {...buttonInteraction({label,onPress,disabled,expanded})}
  minWidth={0} width="100%" minHeight={50} height="auto" paddingVertical={6} paddingHorizontal={bare?0:8}
  flexShrink={1} borderRadius={10} borderWidth={1}
  borderColor={{default:bare?'transparent':brand.border,'focus-visible':brand.primary}} borderTopColor={bare?routineTone.line:undefined} backgroundColor={bare?'transparent':brand.surface}
  opacity={{default:1,press:.85,disabled:.6}} justifyContent="space-between">
  <XStack gap={6} alignItems="center" minWidth={0} flexShrink={1} flexGrow={1}>
   {icon&&<RoutineIconTile name={icon} size={22} fill={brand.iconLavender} color={brand.primary}/>}
   <YStack minWidth={0} flexShrink={1}>
    <Text fontFamily="brand" fontSize={16} lineHeight={1.25} fontWeight="700" color={bare?brand.primary:brand.ink} flexShrink={1}>{value}{isWeb&&detail?' ':''}</Text>
    {detail&&<Text fontFamily="brand" fontSize={12} lineHeight={1.25} color={brand.muted} flexShrink={1}>{detail}</Text>}
   </YStack>
  </XStack>
  <RoutineGlyph name={expanded?'up':'down'} size={16} color={brand.primary}/>
 </TamaguiButton>;
}
