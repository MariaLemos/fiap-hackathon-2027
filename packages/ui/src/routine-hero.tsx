import { type ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineSparkles } from './routine-sparkles';
import { RoutineText } from './routine-text';

export function RoutineHero({children,wide}:{children:ReactNode;wide:boolean}){return <YStack testID="routine-hero" minWidth={0} flexGrow={1} backgroundColor={brand.primary} borderRadius={20} padding={16} gap={12}><RoutineText size={12} bold color={brand.surface}>Seu próximo passo</RoutineText><XStack alignItems="center" gap={12} minWidth={0}>{children}{wide&&<RoutineSparkles/>}</XStack></YStack>;}
