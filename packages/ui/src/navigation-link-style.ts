import { brand,routineTone } from './tokens';

export type NavigationLinkTone = 'agenda'|'rewards'|'home'|'section-action'|'logo';

/** Real links, not command buttons. Retain the established platform layout and tones. */
export function navigationLinkStyle(tone:NavigationLinkTone|undefined,platform:'web'|'native'){
 const home=tone==='home',section=tone==='section-action',shortcut=tone==='agenda'||tone==='rewards';
 if(tone==='logo')return {minWidth:48,minHeight:48,paddingHorizontal:0,paddingVertical:0,borderRadius:8,borderWidth:0,borderColor:'transparent',backgroundColor:'transparent'};
 const web=platform==='web';
 const backgroundColor=home?brand.primary:section?brand.lavender:tone==='agenda'?routineTone.mint:tone==='rewards'?routineTone.honey:brand.surface;
 return {
  minHeight:48, paddingHorizontal:web?(shortcut?12:16):(tone?12:16),
  paddingVertical:web?(home||shortcut?12:10):(tone?12:10),
  borderRadius:web&&(home||section)?14:16,
  borderWidth:section?1:web?(shortcut?0:2):(tone?0:2),
  borderColor:brand.primary,backgroundColor,
 };
}
export function navigationLinkTextColor(tone:NavigationLinkTone|undefined){
 return tone==='home'?brand.surface:tone==='section-action'?brand.primary:brand.ink;
}
