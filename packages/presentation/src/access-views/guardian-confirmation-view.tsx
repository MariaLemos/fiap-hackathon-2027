'use client';
import { AccessAction,BrandText,Surface } from '@hackathon/ui';
import type { Frame } from './access-view-types';
import { FrameLayout } from './frame-layout';
/** Only render after the authoritative signup outcome requires confirmation. */
export function GuardianConfirmationView({ logo, onBackToLogin }: Frame & { onBackToLogin: () => void }) {
  return <FrameLayout logo={logo}>
    <Surface tone="support">
      <BrandText title>Confirme seu e-mail</BrandText>
      <BrandText>Verifique sua caixa de entrada e siga as instruções para confirmar o cadastro. Você ainda não entrou na sua conta.</BrandText>
      <BrandText>Depois de confirmar, volte e entre com seu e-mail e senha. Se não encontrar a mensagem, procure também no spam.</BrandText>
      <AccessAction onPress={onBackToLogin}>Voltar para entrar</AccessAction>
    </Surface>
  </FrameLayout>;
}

