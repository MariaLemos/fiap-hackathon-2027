'use client';
import type { AccessError } from '@hackathon/core';
import { BrandText,Feedback,ScreenFrame,Surface,AccessAction } from '@hackathon/ui';
import { useAppNavigation } from '../navigation';
export function AccessFeedback({ error, retry, signOut }: { error?: AccessError; retry: () => void; signOut?: () => void }) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo}><Feedback state={error ? 'error' : 'loading'} retry={retry} />
    {error && <Surface><BrandText>Não foi possível verificar o acesso com segurança.</BrandText>
      {signOut && <AccessAction secondary onPress={signOut}>Encerrar acesso neste aparelho</AccessAction>}
    </Surface>}</ScreenFrame>;
}
