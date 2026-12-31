'use client';
import { AccessAction,AccessField,BrandText,Surface,type FieldControl } from '@hackathon/ui';
import type { Frame,FormAction } from './access-view-types';
import { FrameLayout } from './frame-layout';
import { Problem } from './problem';
import { Pending } from './pending';
export function GuardianAccessView({ logo, mode, email, password, pending = false, errorCode, onSubmit, onSwitchMode, onCancel, onInvite }: Frame & FormAction & {
  mode: 'login' | 'signup'; email: FieldControl; password: FieldControl; onSwitchMode: () => void; onCancel?: () => void; onInvite?: () => void;
}) {
  const signup = mode === 'signup';
  return <FrameLayout logo={logo}>
    <BrandText title>{signup ? 'Crie sua conta' : 'Bem-vindo de volta'}</BrandText>
    <BrandText>{signup ? 'Organize os pequenos passos da sua família, com seu próprio acesso.' : 'Entre com seu e-mail e senha de responsável.'}</BrandText>
    <Surface>
      <AccessField label="E-mail" testID="guardian-email" kind="email" field={email} disabled={pending} />
      <AccessField label="Senha" testID="guardian-password" kind={signup ? 'new-password' : 'password'} field={password} disabled={pending} onSubmit={onSubmit}
        hint={signup ? 'Use uma senha que você não compartilha com as crianças.' : undefined} />
      <Problem errorCode={errorCode} />
      <Pending pending={pending} />
      <AccessAction disabled={pending} onPress={onSubmit}>{pending ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}</AccessAction>
      <AccessAction secondary disabled={pending} onPress={onSwitchMode}>{signup ? 'Já tenho conta' : 'Criar uma conta'}</AccessAction>
      {onInvite && <AccessAction secondary disabled={pending} onPress={onInvite}>Recebi um convite</AccessAction>}
      {onCancel && <AccessAction secondary disabled={pending} onPress={onCancel}>Voltar ao início</AccessAction>}
    </Surface>
  </FrameLayout>;
}

