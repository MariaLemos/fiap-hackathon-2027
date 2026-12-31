import type { ReactNode } from 'react';
import { Button as TamaguiButton, Text, XStack, YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineGlyph } from './routine-glyph';
import { buttonInteraction } from './button-interaction';

/** Selectable options share semantics, not the four standalone action variants. */
export function SegmentOption({label,display=label,children,icon,onPress,disabled=false,selected=false,testID,flex=false,
 appearance='segment',focusRef,expanded,compact=false}:{
 label?:string;display?:ReactNode;children?:ReactNode;icon?:string;onPress:()=>void;disabled?:boolean;selected?:boolean;
 testID?:string;flex?:boolean;appearance?:'segment'|'outlined';compact?:boolean;focusRef?:(instance:unknown)=>void;expanded?:boolean;
}){
 // B06's outline choices deliberately retain their original white/roxo border,
 // while compact profile switches retain their existing lilac/purple appearance.
 const outlined=appearance==='outlined',fg=selected?brand.surface:brand.primary;
 const content=children??display;
 return <TamaguiButton testID={testID} ref={focusRef} onPress={onPress} disabled={disabled}
  {...buttonInteraction({label,onPress,disabled,selected,expanded})}
  minHeight={48} minWidth={48} height="auto" flexGrow={flex?1:outlined?undefined:0} flexBasis={flex?100:undefined} flexShrink={1} maxWidth="100%"
  paddingVertical={outlined?12:8} paddingHorizontal={outlined?(compact?8:16):12} borderRadius={outlined?16:12}
  backgroundColor={selected?brand.primary:outlined?brand.surface:brand.lavender}
  borderWidth={outlined?2:0} borderColor={{default:brand.primary,'focus-visible':brand.ink}}
  opacity={{default:1,press:.85,disabled:outlined?.65:.55}} alignItems="center" justifyContent="center">
  <XStack gap={8} alignItems="center" justifyContent="center" minWidth={0} flexShrink={1}>
   {icon&&<RoutineGlyph name={icon} size={17} color={fg}/>}
   {content!==''&&content!==undefined&&content!==null&&<YStack minWidth={0} flexShrink={1}><Text testID={testID?testID+'-label':undefined} fontFamily="brand"
    fontSize={outlined?16:14} lineHeight={outlined?1.5:1.4} fontWeight="700" color={fg} flexShrink={1} maxWidth="100%" textAlign="center">{content}</Text></YStack>}
  </XStack>
 </TamaguiButton>;
}
