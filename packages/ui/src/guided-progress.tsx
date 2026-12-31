import { XStack,YStack,isWeb } from 'tamagui';
import { brand } from './tokens';
import { RoutineText } from './routine-text';

export function GuidedProgress({done,total,current}:{done:number;total:number;current:number}){return <YStack gap={4}><XStack gap={4} width="100%" {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>{Array.from({length:total},(_,i)=><YStack key={i} flexGrow={1} flexBasis={0} minWidth={0} height={5} borderRadius={3} backgroundColor={i<done?brand.mint:i===current?brand.surface:brand.lavender} opacity={i>current?0.45:1}/>)}</XStack><RoutineText size={12} color={brand.surface}>{done} de {total} etapas feitas</RoutineText></YStack>;}
