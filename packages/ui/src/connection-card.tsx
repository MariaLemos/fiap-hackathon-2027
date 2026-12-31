import { Text,YStack,isWeb } from 'tamagui';
import { Button } from './button';
import { Heading } from './heading';
import { BodyText } from './body-text';
import { BrandCanvas } from './brand-canvas';

const backendMessages = {
  idle: 'Conexão ainda não verificada.',
  checking: 'Verificando conexão…',
  available: 'Backend local ou de demonstração respondeu.',
  unavailable: 'Backend indisponível. Tente novamente.',
  'config-unavailable': 'Configuração do backend indisponível.',
} as const;

export interface ConnectionCardProps {
  confirmed: boolean;
  onConfirm: () => void;
  backendStatus?: keyof typeof backendMessages;
  onProbe?: () => void;
}

export function ConnectionCard({ confirmed, onConfirm, backendStatus, onProbe }: ConnectionCardProps) {
  return (
    <BrandCanvas><YStack testID="foundation-card" position="relative" zIndex={1} flex={1} width="100%" maxWidth={560} alignSelf="center" justifyContent="center" padding={24} gap={20} backgroundColor="background">
      <Heading color="color" level={1} testID="foundation-title">Hackathon 2027</Heading>
      <BodyText color="color" testID="foundation-description">Componente compartilhado entre Web e Mobile.</BodyText>
      <Button variant="primary" onPress={onConfirm} label="Testar interação">
        Testar interação
      </Button>
      <Text {...(isWeb?{'aria-live':'polite' as const}:{accessibilityLiveRegion:'polite' as const})} color="color">
        {confirmed ? 'Interação confirmada.' : 'Aguardando interação.'}
      </Text>
      {backendStatus && <>
        <Button variant="secondary" onPress={()=>onProbe?.()} label="Verificar conexão" disabled={!onProbe||backendStatus === 'checking'}>
          Verificar conexão
        </Button>
        <Text {...(isWeb?{'aria-live':'polite' as const}:{accessibilityLiveRegion:'polite' as const})} color="color">{backendMessages[backendStatus]}</Text>
      </>}
    </YStack></BrandCanvas>
  );
}
