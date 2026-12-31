import type { KeyboardEvent } from 'react';
import { isWeb } from 'tamagui';

type Interaction = { label?:string; onPress:()=>void; disabled:boolean; selected?:boolean; expanded?:boolean };

/** Shared semantics for ordinary actions and selectable controls. */
export function buttonInteraction({label,onPress,disabled,selected,expanded}:Interaction){
 return isWeb ? {
  'aria-label':label,
  ...(selected===undefined?{}:{'aria-pressed':selected}),
  ...(expanded===undefined?{}:{'aria-expanded':expanded}),
  render:<button type="button" disabled={disabled}/>,
  onKeyDown:(event:KeyboardEvent<HTMLElement>)=>{
   if(event.key==='Enter'){
    event.preventDefault();
    if(!disabled&&!event.repeat)onPress();
   }
  },
 } : {
  accessible:true, accessibilityLabel:label, accessibilityRole:'button' as const,
  accessibilityState:{disabled,...(selected===undefined?{}:{selected}),...(expanded===undefined?{}:{expanded})},
 };
}
