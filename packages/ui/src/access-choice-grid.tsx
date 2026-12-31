import { Children,useId,type PropsWithChildren } from 'react';
import { XStack,YStack,Text,isWeb } from 'tamagui';
import { brand } from './tokens';

export function AccessChoiceGrid({ label, error, compact = true, children }: PropsWithChildren<{ label: string; error?: string; compact?: boolean }>) {
 const id=useId()+'-selection-error';
 const items=Children.map(children,child=><YStack flexGrow={1} flexBasis={100} minWidth={0} maxWidth="100%">{child}</YStack>);
 return <YStack gap={8} {...(isWeb?{role:'group' as const,'aria-label':label,'aria-invalid':Boolean(error),'aria-describedby':error?id:undefined}:{})}>
  {compact?<XStack gap={8} flexWrap="wrap" width="100%">{items}</XStack>:<YStack gap={8}>{children}</YStack>}
  {error&&<Text id={id} role="alert" {...(isWeb?{'aria-live':'polite' as const}:{accessibilityLiveRegion:'polite' as const})} fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.error}>{error}</Text>}
 </YStack>;
}
