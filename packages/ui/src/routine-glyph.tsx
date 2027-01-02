import { YStack, isWeb } from 'tamagui';
import { brand, type RoutineColor } from './tokens';

/** Small line drawings are built from layout primitives on both platforms.
 * Decorative only: the adjacent label is the accessible information. */
type Point=readonly [number,number];type Line=readonly [Point,Point];
const paths:Record<string,readonly (readonly Point[])[]>={
 morning:[[[12,1],[12,4]],[[12,20],[12,23]],[[1,12],[4,12]],[[20,12],[23,12]],[[4,4],[6,6]],[[18,18],[20,20]],[[4,20],[6,18]],[[18,6],[20,4]]],
 afternoon:[[[2,17],[22,17]],[[2,21],[22,21]],[[6,14],[7,10],[10,8],[14,8],[17,10],[18,14]],[[12,2],[12,5]],[[3,6],[6,8]],[[21,6],[18,8]]],
 evening:[[[15,2],[10,2],[6,5],[4,10],[5,16],[9,20],[15,21],[20,18],[22,14],[18,15],[13,13],[11,9],[12,5],[15,2]]],
 book:[[[12,5],[8,3],[2,3],[2,20],[8,20],[12,22],[16,20],[22,20],[22,3],[16,3],[12,5],[12,22]]],
 star:[[[12,2],[15,9],[23,9],[17,14],[19,22],[12,17],[5,22],[7,14],[1,9],[9,9],[12,2]]],
 tooth:[[[5,3],[9,2],[12,4],[15,2],[19,3],[21,7],[20,12],[17,21],[14,21],[13,14],[11,14],[10,21],[7,21],[4,12],[3,7],[5,3]]],
 home:[[[2,11],[12,2],[22,11]],[[5,10],[5,21],[19,21],[19,10]],[[10,21],[10,15],[14,15],[14,21]]],
 sports:[[[5,5],[19,19]],[[19,5],[5,19]],[[12,1],[12,23]]],
 sleep:[[[15,2],[10,2],[6,5],[4,10],[5,16],[9,20],[15,21],[20,18],[22,14],[18,15],[13,13],[11,9],[12,5],[15,2]]],
 meal:[[[4,2],[4,11],[8,11],[8,2]],[[6,2],[6,22]],[[17,2],[14,9],[17,13],[17,22]]],
 heart:[[[12,21],[3,12],[2,8],[4,4],[8,3],[12,7],[16,3],[20,4],[22,8],[21,12],[12,21]]],
 cat:[[[4,10],[3,3],[9,7],[15,7],[21,3],[20,10],[22,14],[20,19],[16,22],[8,22],[4,19],[2,14],[4,10]],[[7,13],[9,13]],[[15,13],[17,13]],[[11,16],[13,16],[12,18],[11,16]],[[12,18],[10,19]],[[12,18],[14,19]]],
 butterfly:[[[12,11],[8,4],[4,2],[1,5],[2,10],[6,13],[3,16],[4,20],[8,21],[12,15]],[[12,11],[16,4],[20,2],[23,5],[22,10],[18,13],[21,16],[20,20],[16,21],[12,15]],[[12,8],[12,21]],[[12,8],[9,4]],[[12,8],[15,4]]],
 crown:[[[2,7],[7,12],[12,3],[17,12],[22,7],[19,20],[5,20],[2,7]],[[5,17],[19,17]]],
 calendar:[[[3,5],[21,5],[21,21],[3,21],[3,5]],[[3,10],[21,10]],[[7,2],[7,7]],[[17,2],[17,7]],[[7,14],[9,14]],[[14,14],[16,14]],[[7,17],[9,17]]],
 gift:[[[3,9],[21,9],[21,21],[3,21],[3,9]],[[2,6],[22,6],[22,10],[2,10],[2,6]],[[12,6],[12,21]],[[12,6],[7,2],[4,2],[4,4],[12,6],[17,2],[20,2],[20,4],[12,6]]],
 refresh:[[[20,10],[18,5],[14,3],[8,3],[4,6],[2,12],[4,18],[9,21],[15,21],[19,17]],[[15,10],[20,10],[20,5]]],
 plus:[[[12,4],[12,20]],[[4,12],[20,12]]],
 close:[[[5,5],[19,19]],[[19,5],[5,19]]],
 down:[[[4,9],[12,17],[20,9]]],up:[[[4,15],[12,7],[20,15]]],left:[[[15,4],[7,12],[15,20]]],right:[[[9,4],[17,12],[9,20]]],
 exit:[[[10,3],[3,3],[3,21],[10,21]],[[8,12],[21,12]],[[16,7],[21,12],[16,17]]],
 settings:[[[9,2],[15,2],[15,5],[18,6],[20,4],[22,7],[20,9],[21,12],[23,13],[21,17],[18,16],[16,18],[16,22],[9,22],[9,19],[6,18],[4,20],[2,16],[4,14],[3,11],[1,10],[3,6],[6,7],[9,5],[9,2]]],
 check:[[[4,12],[9,17],[20,6]]],clock:[[[12,5],[12,12],[17,15]]],
 hourglass:[[[4,3],[20,3]],[[4,21],[20,21]],[[6,3],[6,7],[18,17],[18,21]],[[18,3],[18,7],[6,17],[6,21]]],
};
const circles:Record<string,readonly [number,number,number][] >={morning:[[12,12,5]],sports:[[12,12,10]],clock:[[12,12,10]],settings:[[12,12,3]]};
function segments(name:string):Line[]{return (paths[name]??paths.star).flatMap(path=>path.slice(1).map((p,i)=>[path[i],p] as const));}
// Normalize subpixel geometry across Node SSR and Chromium math implementations.
const stable=(value:number)=>Math.round(value*1e6)/1e6;
export function RoutineGlyph({name,size=24,color=brand.ink,testID,weight=1.8}:{name:string;size?:number;color?:RoutineColor;testID?:string;weight?:number}){
 const scale=size/24,stroke=stable(weight*scale);
 return <YStack testID={testID} position="relative" width={size} height={size} flexShrink={0} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>
  {segments(name).map(([[x1,y1],[x2,y2]],i)=>{
   const dx=(x2-x1)*scale,dy=(y2-y1)*scale,len=stable(Math.hypot(dx,dy));
   return <YStack key={i} position="absolute" left={stable((x1+x2)*scale/2-len/2)} top={stable((y1+y2)*scale/2-stroke/2)} width={len} height={stroke} backgroundColor={color} borderRadius={stable(stroke/2)} style={{transform:[{rotate:(stable(Math.atan2(dy,dx))+'rad') as `${number}rad`}]}}/>;
  })}
  {(circles[name]??[]).map(([cx,cy,r],i)=><YStack key={'c'+i} position="absolute" left={(cx-r)*scale} top={(cy-r)*scale} width={2*r*scale} height={2*r*scale} borderWidth={stroke} borderColor={color} borderRadius={r*scale}/>)}
 </YStack>;
}
