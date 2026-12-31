import { type ReactNode } from 'react';
import { XStack } from 'tamagui';
import { routineTone } from './tokens';

export function RoutineSegment({children}:{children:ReactNode}){return <XStack alignSelf="flex-start" width="100%" maxWidth={440} minWidth={0} backgroundColor={routineTone.lavender} borderRadius={14} padding={3} gap={4} flexWrap="wrap">{children}</XStack>;}
