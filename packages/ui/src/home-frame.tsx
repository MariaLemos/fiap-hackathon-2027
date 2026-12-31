import type { ReactNode } from 'react';
import { ScrollView,YStack } from 'tamagui';
import { brand } from './tokens';
import { BrandCanvas } from './brand-canvas';
import { RoutineText } from './routine-text';
import { useRoutineWide } from './routine-responsive';

export function HomeFrame({logo,children}:{logo:ReactNode;children:ReactNode}){
 const wide=useRoutineWide();
 return <BrandCanvas><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} contentContainerStyle={{flexGrow:1}}>
  <YStack flexGrow={1} width="100%" position="relative" justifyContent={wide?'center':'flex-start'}>
   <YStack width="100%" maxWidth={940} alignSelf="center" position="relative" zIndex={1} paddingHorizontal={wide?36:20} paddingVertical={wide?52:20} gap={wide?30:20}>
    <YStack alignItems="center" gap={wide?14:10}>
     {logo}
     <RoutineText heading level={1} bold center color={brand.primary} size={wide?40:28} testID="home-title">Pequenos passos, grandes conquistas</RoutineText>
     <RoutineText center size={wide?18:16} color={brand.muted}>Uma rotina mais leve para crescer em família.</RoutineText>
    </YStack>
    {children}
   </YStack>
  </YStack>
 </ScrollView></BrandCanvas>;
}
