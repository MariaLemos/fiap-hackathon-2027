import { Button, Text, YStack } from 'tamagui';
import { BrandCanvas } from './brand-backdrop';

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
    <BrandCanvas><YStack testID="foundation-card" position="relative" zIndex={1} flex={1} width="100%" maxWidth={560} alignSelf="center" justifyContent="center" padding={24} gap={20} backgroundColor="transparent">
      <Text accessibilityRole="header" fontSize={28} fontWeight="700" color="color">Hackathon 2027</Text>
      <Text fontSize={16} color="color">Componente compartilhado entre Web e Mobile.</Text>
      <Button onPress={onConfirm} accessibilityLabel="Testar interação">
        Testar interação
      </Button>
      <Text accessibilityLiveRegion="polite" color="color">
        {confirmed ? 'Interação confirmada.' : 'Aguardando interação.'}
      </Text>
      {backendStatus && <>
        <Button onPress={onProbe} accessibilityLabel="Verificar conexão" disabled={backendStatus === 'checking'}>
          Verificar conexão
        </Button>
        <Text accessibilityLiveRegion="polite" color="color">{backendMessages[backendStatus]}</Text>
      </>}
    </YStack></BrandCanvas>
  );
}
