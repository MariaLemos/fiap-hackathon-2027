import { YStack,isWeb } from 'tamagui';
import { brand,routineTone } from './tokens';
import { useRoutineWide,useRoutineCompactScale } from './routine-responsive';
import { RoutineText } from './routine-text';

export function RoutineClockFace({label,remainingRatio}:{label:string;remainingRatio:number}){
 const large=useRoutineCompactScale(),wide=useRoutineWide(),size=wide?160:120,radius=size/2-12,marks=24,active=Math.ceil(Math.max(0,Math.min(1,remainingRatio))*marks);
 return <YStack alignItems="center" gap={8} testID="guided-clock-face">
  {!large&&label.length<=(wide?8:6)?<YStack width={size} height={size} position="relative" alignItems="center" justifyContent="center">
   <YStack position="absolute" width={size} height={size} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>
    {Array.from({length:marks},(_,i)=>{const theta=i*Math.PI*2/marks;return <YStack key={i} position="absolute" width={4} height={12} borderRadius={2} left={size/2-2+radius*Math.sin(theta)} top={size/2-6-radius*Math.cos(theta)} backgroundColor={i<active?brand.primary:routineTone.line} style={{transform:[{rotate:(theta+'rad') as `${number}rad`}]}}/>;})}
   </YStack>
   <RoutineText size={28} bold center testID="guided-clock-value">{label}</RoutineText>
  </YStack>:<><RoutineText size={large?22:28} bold center testID="guided-clock-value">{label}</RoutineText><YStack width="100%" backgroundColor={routineTone.line} height={10} borderRadius={5} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}><YStack backgroundColor={brand.primary} height={10} borderRadius={5} width={Math.max(0,Math.min(100,remainingRatio*100))+'%' as `${number}%`}/></YStack></>}
 </YStack>;
}
