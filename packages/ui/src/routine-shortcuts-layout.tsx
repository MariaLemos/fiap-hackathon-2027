import { type ReactNode } from 'react';
import { YStack } from 'tamagui';

export function RoutineShortcutsLayout({children,wide}:{children:ReactNode;wide:boolean}){return <YStack gap={12} width={wide?'100%':undefined}>{children}</YStack>;}
