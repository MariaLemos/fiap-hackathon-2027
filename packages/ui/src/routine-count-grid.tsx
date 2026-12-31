import type { PropsWithChildren } from 'react';
import { XStack } from 'tamagui';

export function RoutineCountGrid({children}:PropsWithChildren){
 return <XStack gap={8} flexWrap="wrap" width="100%">{children}</XStack>;
}
