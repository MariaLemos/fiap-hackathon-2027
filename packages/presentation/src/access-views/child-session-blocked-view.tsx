'use client';
import { AccessAction,BrandText,Surface } from '@hackathon/ui';
import type { Frame } from './access-view-types';
import { FrameLayout } from './frame-layout';
/** No cached profile details or adult navigation are available in blocked child states. */
export function ChildSessionBlockedView({ logo, reason, onPairAgain, onCancel }: Frame & {
  reason: 'signed-out' | 'unpaired-child' | 'revoked'; onPairAgain: () => void; onCancel?: () => void;
}) {
  return <FrameLayout logo={logo}>
    <Surface tone="support">
      <BrandText title>{reason === 'revoked' ? 'O acesso deste aparelho terminou' : 'Você ainda não entrou'}</BrandText>
      <BrandText>Peça a ajuda do seu responsável para conseguir um novo código de acesso ao seu perfil.</BrandText>
      <BrandText>Seu progresso fica salvo no perfil. Não é preciso criar outro.</BrandText>
      <AccessAction onPress={onPairAgain}>Informar novo código</AccessAction>
      {onCancel && <AccessAction secondary onPress={onCancel}>Voltar ao início</AccessAction>}
    </Surface>
  </FrameLayout>;
}
