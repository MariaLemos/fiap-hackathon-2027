import type { ReactNode } from 'react';
import { XStack,YStack,isWeb } from 'tamagui';
import { brand,routineTone } from './tokens';
import { RoutineText } from './routine-text';
import { useRoutineWide,useRoutineCompactScale } from './routine-responsive';
import { HomeIllustration } from './home-illustration';
import type { HomeArea } from './home-area';

export function HomeAreaCard({area,title,description,action}:{area:HomeArea;title:string;description:string;action:ReactNode}){
 const wide=useRoutineWide(),large=useRoutineCompactScale();
 const guardian=area==='guardian';
 return <YStack testID={'home-card-'+area} flexGrow={wide?1:0} flexBasis={wide?0:undefined} flexShrink={1} minWidth={0} maxWidth="100%"
  backgroundColor={guardian?brand.surface:brand.panelLavender} borderWidth={1} borderColor={routineTone.line} borderRadius={24}
  {...(isWeb?{boxShadow:'0 8px 24px rgba(37,35,67,0.07)'}:{})}
  padding={wide?24:16} gap={wide?16:12}>
  <XStack gap={12} alignItems="center" minWidth={0}>
   <YStack flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0}><RoutineText heading bold size={wide?22:20}>{title}</RoutineText></YStack>
   {!large&&<HomeIllustration area={area}/>}
  </XStack>
  <YStack flexGrow={wide?1:0} minWidth={0}><RoutineText color={brand.muted}>{description}</RoutineText></YStack>
  {action}
 </YStack>;
}
