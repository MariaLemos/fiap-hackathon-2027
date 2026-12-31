import { Text,XStack,isWeb } from 'tamagui';
import { brand } from './tokens';

export function RoutineSparkles(){return <XStack gap={4} alignItems="center" flexShrink={0} {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}><Text color={brand.mint} fontSize={18}>✦</Text><Text color={brand.honey} fontSize={36}>✦</Text><Text color={brand.coral} fontSize={14}>✦</Text></XStack>;}
