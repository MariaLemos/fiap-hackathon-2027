import type { ReactNode } from 'react';
import { View, useWindowDimensions, type ViewStyle } from 'react-native';
import { YStack, isWeb } from 'tamagui';

type Tone = 'paper' | 'banner';
type SparklePosition = Partial<Pick<ViewStyle, 'top' | 'right' | 'bottom' | 'left'>>;

// Opaque, pre-blended versions of the CresceDia brand palette. Deliberately
// quiet even behind unboxed labels; overlapping shapes do not darken the page.
const fills = {
  paper: {violet:'#EDE9F8', honey:'#FAEFD9', mint:'#E4F4EE', coral:'#FAE8E7'},
  banner: {violet:'#6556B9', honey:'#6150A9', mint:'#5A50B2', coral:'#6050AC'},
} as const;

// Four concave points, inspired by the mark, not a typographic glyph. Fixed
// geometry is independent of the system font, dynamic type and platform emoji.
function Sparkle({size, color, position}: {size:number; color:string; position:SparklePosition}) {
  const core = Math.round(size * 0.28);
  const tip = (size - core) / 2;
  const half = core / 2;
  const common:ViewStyle = {
    position:'absolute', width:0, height:0, borderColor:'transparent', borderStyle:'solid',
  };
  return <View style={{position:'absolute', width:size, height:size, ...position}}>
    <View style={{position:'absolute', top:tip-0.7, left:tip-0.7, width:core+1.4, height:core+1.4, backgroundColor:color}}/>
    <View style={{...common, top:0, left:tip, borderBottomWidth:tip, borderLeftWidth:half, borderRightWidth:half, borderBottomColor:color}}/>
    <View style={{...common, bottom:0, left:tip, borderTopWidth:tip, borderLeftWidth:half, borderRightWidth:half, borderTopColor:color}}/>
    <View style={{...common, left:0, top:tip, borderRightWidth:tip, borderTopWidth:half, borderBottomWidth:half, borderRightColor:color}}/>
    <View style={{...common, right:0, top:tip, borderLeftWidth:tip, borderTopWidth:half, borderBottomWidth:half, borderLeftColor:color}}/>
  </View>;
}

/**
 * Decorative sibling behind content, never changes flow, touch targets or
 * accessibility tree. Mount once in a relative page frame or rounded banner.
 * The parent retains its original background; foreground is relative/zIndex=1.
 * Use quiet in focused tasks (same motif, reduced density).
 */
export function BrandBackdrop({tone='paper', quiet=false, radius=0}:{tone?:Tone; quiet?:boolean; radius?:number}) {
  const {width,fontScale} = useWindowDimensions();
  const wide = width >= 768 && (fontScale ?? 1) <= 1.3;
  const color = fills[tone];
  return <YStack testID={'brand-backdrop-'+tone} position="absolute" top={0} right={0} bottom={0} left={0}
    zIndex={0} overflow="hidden" borderRadius={radius} pointerEvents="none"
    {...(isWeb ? {'aria-hidden':true as const} : {accessible:false, importantForAccessibility:'no-hide-descendants' as const})}>
    {tone==='banner' ? <>
      <Sparkle size={wide?72:44} color={color.violet} position={{top:10,right:12}}/>
      <Sparkle size={wide?24:16} color={color.mint} position={{top:6,right:wide?92:62}}/>
      <Sparkle size={wide?50:32} color={color.honey} position={{bottom:10,left:10}}/>
    </> : quiet ? <>
      <Sparkle size={wide?66:32} color={color.violet} position={{top:76,right:12}}/>
      <Sparkle size={wide?44:24} color={color.mint} position={{bottom:12,left:10}}/>
    </> : <>
      <Sparkle size={wide?164:74} color={color.violet} position={{top:wide?28:14,left:wide?24:6}}/>
      <Sparkle size={wide?44:20} color={color.coral} position={{top:wide?22:8,left:wide?202:86}}/>
      <Sparkle size={wide?92:40} color={color.honey} position={{top:wide?64:34,right:wide?30:8}}/>
      <Sparkle size={wide?28:14} color={color.violet} position={{top:wide?166:82,right:wide?104:48}}/>
      <Sparkle size={wide?142:64} color={color.mint} position={{bottom:wide?20:14,right:wide?24:8}}/>
      <Sparkle size={wide?40:18} color={color.coral} position={{bottom:wide?34:22,right:wide?184:78}}/>
      <Sparkle size={wide?70:32} color={color.honey} position={{bottom:wide?52:20,left:wide?34:8}}/>
    </>}
  </YStack>;
}

/** One common canvas for every app route; keeps motif anchored to the viewport. */
export function BrandCanvas({children,quiet=false}:{children:ReactNode;quiet?:boolean}) {
 return <YStack flex={1} width="100%" position="relative" backgroundColor="#FBF9FF">
  <BrandBackdrop quiet={quiet}/>
  {children}
 </YStack>;
}
