import { Button, Text, YStack } from 'tamagui';

export interface ConnectionCardProps {
  confirmed: boolean;
  onConfirm: () => void;
}

export function ConnectionCard({ confirmed, onConfirm }: ConnectionCardProps) {
  return (
    <YStack testID="foundation-card" flex={1} width="100%" maxWidth={560} alignSelf="center" justifyContent="center" padding={24} gap={20} backgroundColor="background">
      <Text accessibilityRole="header" fontSize={28} fontWeight="700" color="color">Hackathon 2027</Text>
      <Text fontSize={16} color="color">Componente compartilhado entre Web e Mobile.</Text>
      <Button onPress={onConfirm} accessibilityLabel="Testar interação">
        Testar interação
      </Button>
      <Text accessibilityLiveRegion="polite" color="color">
        {confirmed ? 'Interação confirmada.' : 'Aguardando interação.'}
      </Text>
    </YStack>
  );
}
