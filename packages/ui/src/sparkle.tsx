import { View,type ViewStyle } from 'react-native';

type SparklePosition = Partial<Pick<ViewStyle, 'top' | 'right' | 'bottom' | 'left'>>;


// Four concave points, inspired by the mark, not a typographic glyph. Fixed
// geometry is independent of the system font, dynamic type and platform emoji.
export function Sparkle({size, color, position}: {size:number; color:string; position:SparklePosition}) {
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
