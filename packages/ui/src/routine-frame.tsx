import { type ReactNode } from 'react';
import { XStack,YStack,ScrollView } from 'tamagui';
import { brand,routineTone } from './tokens';
import { useRoutineWide } from './routine-responsive';
import { BrandCanvas } from './brand-canvas';

export function RoutineFrame({logo,action,children,quiet=false}:{logo:ReactNode;action?:ReactNode;children:ReactNode;quiet?:boolean}){
 const wide=useRoutineWide();
 return <BrandCanvas quiet={quiet}><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
  <YStack backgroundColor={brand.surface} borderBottomWidth={1} borderColor={routineTone.line}>
   <XStack width="100%" maxWidth={980} alignSelf="center" paddingHorizontal={wide?28:16} paddingVertical={12} alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={8}>{logo}{action}</XStack>
  </YStack>
  <YStack width="100%" maxWidth={980} alignSelf="center" paddingHorizontal={wide?28:16} paddingVertical={wide?24:16} gap={16}>{children}</YStack>
 </ScrollView></BrandCanvas>;
}
