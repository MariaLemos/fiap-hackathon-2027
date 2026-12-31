import { YStack,isWeb } from 'tamagui';
import { brand } from './tokens';
import { BrandText } from './brand-text';
import { BrandButton } from './brand-button';

export function Feedback({ state, retry }: { state: 'loading' | 'empty' | 'error'; retry?: () => void }) {
  const title = { loading: 'Carregando…', empty: 'Nada por aqui ainda', error: 'Não foi possível carregar' }[state];
  const body = { loading: 'Aguarde um momento.', empty: 'As informações vão aparecer aqui quando estiverem disponíveis.', error: 'Tente novamente.' }[state];
  return <YStack {...(isWeb?{'aria-live':'polite' as const,role:state==='error'?'alert' as const:undefined}:{accessibilityLiveRegion:'polite' as const,accessibilityRole:state==='error'?'alert' as const:undefined})}
    backgroundColor={state === 'error' ? brand.errorSurface : brand.lavender} padding={20} borderRadius={16} gap={12}>
    <BrandText title level={2} size={20}>{title}</BrandText><BrandText>{body}</BrandText>
    {state === 'error' && retry && <BrandButton onPress={retry}>Tentar novamente</BrandButton>}
  </YStack>;
}
