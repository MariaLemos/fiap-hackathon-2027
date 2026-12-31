import type { ReactNode } from 'react';
import { Button as TamaguiButton, Text, XStack, YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineGlyph } from './routine-glyph';
import { buttonInteraction } from './button-interaction';

type ButtonCommon = {
 onPress:()=>void; disabled?:boolean; testID?:string; expanded?:boolean;
 focusRef?:(instance:unknown)=>void; compact?:boolean; flex?:boolean; flush?:boolean;
};
export type ButtonProps = ButtonCommon & (
 { variant:'icon'; label:string; icon:string; onDark?:boolean; children?:never } |
 { variant?:'primary'|'secondary'|'link'; label?:string; icon?:string; children:ReactNode; onDark?:never }
);

/** Four visual variants. Segment/choice controls are separate UI responsibilities. */
export function Button(props:ButtonProps){
 const {variant='primary',label,icon,onPress,disabled=false,expanded,focusRef,testID,compact=false,flex=false}=props;
 const iconOnly=variant==='icon',onDark=iconOnly&&props.onDark===true;
 const fg=variant==='primary'||onDark?brand.surface:brand.primary;
 const fill=variant==='primary'?brand.primary:variant==='secondary'?brand.surface:'transparent';
 return <TamaguiButton testID={testID} ref={focusRef} onPress={onPress} disabled={disabled}
  {...buttonInteraction({label,onPress,disabled,expanded})}
  minHeight={48} minWidth={48} height="auto" maxWidth="100%" flexShrink={1}
  flexGrow={flex?1:compact?0:undefined} flexBasis={flex?100:undefined}
  paddingVertical={compact?8:12} paddingHorizontal={variant==='link'&&props.flush?0:iconOnly?12:compact?12:16}
  borderRadius={compact?12:16} backgroundColor={fill}
  borderWidth={variant==='link'||iconOnly?2:compact?1:2}
  borderColor={{default:iconOnly||variant==='link'?'transparent':brand.primary,'focus-visible':onDark?brand.surface:brand.ink}}
  opacity={{default:1,press:.85,disabled:compact?.55:.65}} alignItems="center" justifyContent="center">
  <XStack gap={8} minWidth={0} flexShrink={1} alignItems="center" justifyContent="center">
   {icon&&<RoutineGlyph name={icon} size={onDark?23:17} color={fg} weight={onDark?2.4:1.8}/>}
   {!iconOnly&&<YStack minWidth={0} flexShrink={1}>
    <Text testID={compact&&testID?testID+'-label':undefined} fontFamily="brand" fontSize={compact?14:16}
     lineHeight={compact?1.4:1.5} fontWeight="700" color={fg} textAlign="center" flexShrink={1} maxWidth="100%"
     textDecorationLine={variant==='link'?'underline':'none'}>{props.children}</Text>
   </YStack>}
  </XStack>
 </TamaguiButton>;
}
