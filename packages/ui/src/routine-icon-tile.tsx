import { YStack } from 'tamagui';
import { brand,routineTone,type RoutineColor } from './tokens';
import { RoutineGlyph } from './routine-glyph';

export function RoutineIconTile({name,fill=routineTone.lavender,size=36,color=brand.ink,testID}:{name:string;fill?:RoutineColor;size?:number;color?:RoutineColor;testID?:string}){
 return <YStack testID={testID} flexShrink={0} width={size} height={size} backgroundColor={fill} borderRadius={12} alignItems="center" justifyContent="center"><RoutineGlyph name={name} size={Math.round(size*.56)} color={color}/></YStack>;
}
