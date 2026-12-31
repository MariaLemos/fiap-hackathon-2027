'use client';
import { AccessAction,AccessField,BrandText,Button,Surface,RoutineRow,RoutineFlex,useRoutineWide,type FieldControl } from '@hackathon/ui';
import type { Frame,FormAction } from './access-view-types';
import { FrameLayout } from './frame-layout';
import { Problem } from './problem';
import { Pending } from './pending';
export function GuardianAccessView({ logo, mode, email, password, pending = false, errorCode, onSubmit, onSwitchMode, onCancel, onInvite }: Frame & FormAction & {
  mode: 'login' | 'signup'; email: FieldControl; password: FieldControl; onSwitchMode: () => void; onCancel?: () => void; onInvite?: () => void;
}) {
  const signup = mode === 'signup';
  const wide=useRoutineWide();
  const switchAction=<Button variant={signup?'secondary':'link'} compact={!signup} disabled={pending} onPress={onSwitchMode}>{signup ? 'Já tenho conta' : 'Criar uma conta'}</Button>;
  const inviteAction=onInvite&&<Button variant={signup?'secondary':'link'} compact={!signup} disabled={pending} onPress={onInvite}>Recebi um convite</Button>;
  const fields = <>
      <AccessField label="E-mail" testID="guardian-email" kind="email" field={email} disabled={pending} />
      <AccessField label="Senha" testID="guardian-password" kind={signup ? 'new-password' : 'password'} field={password} disabled={pending} onSubmit={onSubmit}
        hint={signup ? 'Use uma senha que você não compartilha com as crianças.' : undefined} />
      <Problem errorCode={errorCode} />
      <Pending pending={pending} />
      <AccessAction disabled={pending} onPress={onSubmit}>{pending ? 'Aguarde…' : signup ? 'Criar conta' : 'Entrar'}</AccessAction>
      {!signup&&wide&&onInvite?<RoutineRow gap={8}><RoutineFlex>{switchAction}</RoutineFlex><RoutineFlex>{inviteAction}</RoutineFlex></RoutineRow>:<>{switchAction}{inviteAction}</>}
      {onCancel && <Button variant={signup?'secondary':'link'} compact={!signup} disabled={pending} onPress={onCancel}>Voltar ao início</Button>}
  </>;
  return <FrameLayout logo={logo}>
    <BrandText title>{signup ? 'Crie sua conta' : 'Bem-vindo de volta'}</BrandText>
    <BrandText>{signup ? 'Organize os pequenos passos da sua família, com seu próprio acesso.' : 'Entre com seu e-mail e senha de responsável.'}</BrandText>
    {signup?<Surface>{fields}</Surface>:fields}
  </FrameLayout>;
}

