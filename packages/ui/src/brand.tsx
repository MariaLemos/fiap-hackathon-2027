import type { PropsWithChildren, ReactNode } from 'react';
import { BrandCanvas } from './brand-backdrop';
import { Button, Text, XStack, YStack, ScrollView, isWeb } from 'tamagui';

export const brand = {
  ink: '#252343', paper: '#FBF9FF', surface: '#FFFFFF', primary: '#5040B0',
  muted: '#625C76', border: '#7A718E', honey: '#FFCA65', mint: '#A8E5CF',
  coral: '#F59285', lavender: '#F4F0FF', panelLavender: '#F0EBFB', iconLavender: '#E4DCFA', warningInk: '#72500D', error: '#A5324D', errorSurface: '#FCE7E8',
} as const;

/** Approved task status palette. The label always conveys the actual state. */
export const taskStatusColors = {
 pending: { fill: brand.surface, text: brand.primary, outlined: true },
 in_progress: { fill: brand.iconLavender, text: brand.primary, outlined: false },
 awaiting_approval: { fill: '#E8F0FC', text: '#284D8A', outlined: false },
 completed: { fill: '#E8F6F0', text: '#20604D', outlined: false },
 overdue: { fill: '#FFF3D8', text: brand.warningInk, outlined: false },
 returned: { fill: brand.errorSurface, text: brand.error, outlined: false },
 cancelled: { fill: '#666A75', text: brand.surface, outlined: false },
} as const;

// Tamagui v3 interprets numeric lineHeight as a ratio, not dp.
export function BrandText({ children, title = false, size }: PropsWithChildren<{ title?: boolean; size?:number }>) {
  return <Text accessibilityRole={title ? 'header' : undefined} fontFamily="brand" fontSize={size ?? (title ? 28 : 16)}
    lineHeight={title ? 1.3 : 1.5} fontWeight={title ? '700' : '400'} color={title?brand.primary:brand.ink} flexShrink={1} maxWidth="100%">{children}</Text>;
}
export function BrandButton({ children, onPress }: PropsWithChildren<{ onPress: () => void }>) {
  return <Button minHeight={48} height="auto" paddingVertical={12} paddingHorizontal={20}
    backgroundColor={brand.primary} color={brand.surface} fontFamily="brand" fontWeight="700"
    borderRadius={16} borderWidth={2} borderColor={{ default: brand.primary, 'focus-visible': brand.ink }}
    opacity={{ default: 1, press: 0.85 }} onPress={onPress}>{children}</Button>;
}
export function Surface({ children, tone = 'neutral' }: PropsWithChildren<{ tone?: 'neutral' | 'support' | 'reward' | 'attention' }>) {
  const color = ({ neutral: brand.surface, support: brand.surface, reward: brand.panelLavender, attention: brand.errorSurface } as const)[tone];
  return <YStack backgroundColor={color} padding={16} borderRadius={20} gap={12} borderWidth={1} borderColor="#DDD7EA" minWidth={0}>{children}</YStack>;
}
export function ScreenFrame({ logo, navigation, children }: PropsWithChildren<{ logo: ReactNode; navigation?: ReactNode }>) {
  return <BrandCanvas><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
    <YStack width="100%" maxWidth={960} alignSelf="center" padding={20} gap={24}>
      <XStack gap={16} alignItems="center" flexWrap="wrap">{logo}{navigation}</XStack>
      {children}
    </YStack>
  </ScrollView></BrandCanvas>;
}
export function Feedback({ state, retry }: { state: 'loading' | 'empty' | 'error'; retry?: () => void }) {
  const title = { loading: 'Carregando…', empty: 'Nada por aqui ainda', error: 'Não foi possível carregar' }[state];
  const body = { loading: 'Aguarde um momento.', empty: 'As informações vão aparecer aqui quando estiverem disponíveis.', error: 'Tente novamente.' }[state];
  return <YStack accessibilityLiveRegion="polite" accessibilityRole={state === 'error' ? 'alert' : undefined}
    backgroundColor={state === 'error' ? brand.errorSurface : brand.lavender} padding={20} borderRadius={16} gap={12}>
    <BrandText title size={20}>{title}</BrandText><BrandText>{body}</BrandText>
    {state === 'error' && retry && <BrandButton onPress={retry}>Tentar novamente</BrandButton>}
  </YStack>;
}
export function Grid({ children }: PropsWithChildren) {
  return <XStack gap={16} flexWrap="wrap">{children}</XStack>;
}
export function GridItem({ children }: PropsWithChildren) {
  return <YStack flexGrow={1} flexBasis={280} minWidth={0} maxWidth="100%">{children}</YStack>;
}

/** Decorative pictogram; title/category convey its meaning separately. */
export function RoutineIcon({glyph}:{glyph:string}){
 return <Text {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no' as const})} fontSize={42} lineHeight={1.2} color={brand.ink}>{glyph}</Text>;
}

/** Keep each label readable at 320px: two cards fit, the third wraps and grows. */
export function RoutineCountGrid({children}:PropsWithChildren){
 return <XStack gap={8} flexWrap="wrap" width="100%">{children}</XStack>;
}
export function RoutineCount({value,label,testID,tone='neutral'}:{value:number;label:string;testID:string;tone?:'neutral'|'support'|'reward'}){
 return <YStack testID={testID} flexGrow={1} flexBasis={128} minWidth={128} maxWidth="100%" backgroundColor={tone==='support'?brand.mint:tone==='reward'?brand.honey:brand.surface} borderRadius={16} padding={10} gap={4} borderWidth={1} borderColor={brand.border}>
  <BrandText title>{value}</BrandText><Text fontFamily="brand" fontSize={14} lineHeight={1.5} color={brand.ink}>{label}</Text>
 </YStack>;
}
