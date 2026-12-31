'use client';
import { AccessAction,AccessField,BrandText,Surface,type FieldControl } from '@hackathon/ui';
import type { Frame,FormAction } from './access-view-types';
import { FrameLayout } from './frame-layout';
import { Problem } from './problem';
import { Pending } from './pending';
export function ChildPairingView({ logo, code, pending = false, errorCode, onSubmit, onCancel }: Frame & FormAction & { code: FieldControl; onCancel?: () => void }) {
  return <FrameLayout logo={logo}>
    <Surface tone="reward">
      <BrandText title>Vamos começar?</BrandText>
      <BrandText>Peça o código de acesso para seu responsável. Você não precisa de e-mail nem senha.</BrandText>
    </Surface>
    <Surface tone="support">
      <AccessField label="Código de acesso" testID="child-code" field={code} kind="code" disabled={pending} onSubmit={onSubmit} />
      <Problem errorCode={errorCode} /><Pending pending={pending} />
      <AccessAction disabled={pending} onPress={onSubmit}>{pending ? 'Aguarde…' : 'Entrar no meu perfil'}</AccessAction>
      <BrandText>Se precisar de ajuda, peça um novo código ao seu responsável.</BrandText>
      {onCancel && <AccessAction secondary disabled={pending} onPress={onCancel}>Voltar ao início</AccessAction>}
    </Surface>
  </FrameLayout>;
}

