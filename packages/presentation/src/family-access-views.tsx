'use client';

import type { PropsWithChildren, ReactNode } from 'react';
import type { AccessError, ChildSummary } from '@hackathon/core';
import { AccessAction, AccessField, AccessNotice, AccessPanel, BrandText, Grid, GridItem, ScreenFrame, Surface, type FieldControl } from '@hackathon/ui';

/** Presentation-only models. The integration owner supplies validated session state and callbacks. */
type Frame = { logo: ReactNode };
type ActionState = { pending?: boolean; errorCode?: AccessError };
type FormAction = ActionState & { onSubmit: () => void };

export function accessErrorMessage(code: AccessError): string {
  switch (code) {
    case 'email_confirmation_required': return 'Confirme seu e-mail antes de entrar.';
    case 'unauthorized': return 'Não foi possível confirmar seu acesso. Entre novamente.';
    case 'forbidden': return 'Você não tem acesso a esta ação.';
    case 'validation_error': return 'Revise as informações e tente novamente.';
    case 'conflict': return 'Não foi possível concluir com essas informações. Revise e tente novamente.';
    case 'invalid_state': return 'Seu acesso mudou. Volte e tente novamente.';
    case 'invalid_code': return 'Esse código não permite entrar. Confira com seu responsável e peça um novo código se precisar.';
    case 'rate_limited': return 'Muitas tentativas. Aguarde antes de tentar novamente.';
    case 'unavailable': default: return 'Não foi possível concluir agora. Confira sua conexão e tente novamente.';
  }
}
function Problem({ errorCode }: ActionState) {
  return errorCode ? <AccessNotice kind="error">{accessErrorMessage(errorCode)}</AccessNotice> : null;
}
function Pending({ pending }: ActionState) {
  return pending ? <AccessNotice kind="info">Aguarde um momento…</AccessNotice> : null;
}
function FrameLayout({ logo, children }: PropsWithChildren<Frame>) {
  return <ScreenFrame logo={logo}><AccessPanel>{children}</AccessPanel></ScreenFrame>;
}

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

export function FamilyCreationView({ logo, name, guardianName, timezone, pending = false, errorCode, onSubmit, onSignOut, onInvite }: Frame & FormAction & {
  name: FieldControl; guardianName: FieldControl; timezone: FieldControl; onSignOut: () => void; onInvite?: () => void;
}) {
  return <FrameLayout logo={logo}>
    <BrandText title>Vamos começar sua família</BrandText>
    <BrandText>Crie o espaço da família para depois cadastrar os perfis das crianças.</BrandText>
    <Surface tone="support">
      <AccessField label="Nome da família" testID="family-name" field={name} disabled={pending} />
      <AccessField label="Seu nome" testID="guardian-name" field={guardianName} disabled={pending} />
      <AccessField label="Fuso horário da família" testID="family-timezone" field={timezone} disabled={pending} onSubmit={onSubmit}
        hint="Confirme o fuso da rotina da família no formato IANA. Ex.: America/Sao_Paulo. Você pode editar o valor sugerido." />
      <Problem errorCode={errorCode} /><Pending pending={pending} />
      <AccessAction disabled={pending} onPress={onSubmit}>{pending ? 'Aguarde…' : 'Criar família'}</AccessAction>
      {onInvite && <AccessAction secondary disabled={pending} onPress={onInvite}>Recebi um convite</AccessAction>}
      <AccessAction secondary disabled={pending} onPress={onSignOut}>Sair da conta</AccessAction>
    </Surface>
  </FrameLayout>;
}

export type ChildCardView = Pick<ChildSummary, 'id' | 'displayName'>;
export function FamilyOverviewView({ logo, familyName, guardianName, children, childName, pending = false, errorCode, onSubmit, onOpenPairing, onSignOut, onChooseFamily, onSettings, onWeek }: Frame & FormAction & {
  familyName: string; guardianName: string; children: readonly ChildCardView[]; childName: FieldControl;
  onOpenPairing: (childId: string) => void; onSignOut: () => void; onChooseFamily?: () => void; onSettings?: () => void; onWeek?:()=>void;
}) {
  return <FrameLayout logo={logo}>
    <BrandText title>{familyName}</BrandText>
    <BrandText>Olá, {guardianName}! Organize os acessos das crianças da sua família.</BrandText>
    <Surface tone="support">
      <BrandText title>Perfis das crianças</BrandText>
      {children.length === 0 ? <AccessNotice kind="info">Nenhum perfil cadastrado. Adicione a primeira criança abaixo.</AccessNotice> :
        <Grid>{children.map(child => <GridItem key={child.id}><Surface>
          <BrandText title>{child.displayName}</BrandText>
          <AccessAction secondary disabled={pending} onPress={() => onOpenPairing(child.id)}>Acesso de {child.displayName}</AccessAction>
        </Surface></GridItem>)}</Grid>}
    </Surface>
    {onWeek&&<AccessAction secondary disabled={pending} onPress={onWeek}>Painel semanal</AccessAction>}
    <Surface>
      <BrandText title>Adicionar criança</BrandText>
      <AccessField label="Nome da criança" testID="child-name" field={childName} disabled={pending} onSubmit={onSubmit} hint="Não é necessário informar e-mail ou senha da criança." />
      <Problem errorCode={errorCode} /><Pending pending={pending} />
      <AccessAction disabled={pending} onPress={onSubmit}>{pending ? 'Aguarde…' : 'Cadastrar criança'}</AccessAction>
    </Surface>
    {onChooseFamily && <AccessAction secondary disabled={pending} onPress={onChooseFamily}>Escolher outra família</AccessAction>}
    {onSettings && <AccessAction secondary disabled={pending} onPress={onSettings}>Configurações</AccessAction>}
    <AccessAction secondary disabled={pending} onPress={onSignOut}>Sair da conta</AccessAction>
  </FrameLayout>;
}

export type PairingCodeView = { id: string; code: string; expiresAtLabel: string };
export type DeviceView = { id: string; label: string; createdAtLabel: string; revokedAtLabel: string | null };
export function PairingAuthorizationView({ logo, childName, code, devices, selectedAccessId, pending = false, errorCode,
  onGenerate, onRevokeCode, onSelectDevice, onConfirmRevocation, onCancelRevocation, onBack, devicesState = 'ready', onRetryDevices, devicesRefreshing = false, onRefreshDevices }: Frame & ActionState & {
  childName: string; code?: PairingCodeView; devices: readonly DeviceView[]; selectedAccessId?: string;
  onGenerate: () => void; onRevokeCode: (codeId: string) => void;
  onSelectDevice: (accessId: string) => void; onConfirmRevocation: (accessId: string) => void;
  onCancelRevocation: () => void; onBack: () => void; devicesState?: 'ready' | 'loading' | 'error'; onRetryDevices?: () => void; devicesRefreshing?: boolean; onRefreshDevices?: () => void;
}) {
  const selected = devices.find(d => d.id === selectedAccessId && d.revokedAtLabel === null);
  return <FrameLayout logo={logo}>
    <BrandText title>Acesso de {childName}</BrandText>
    <BrandText>Autorize um aparelho para que a criança entre apenas no próprio perfil.</BrandText>
    <Surface tone="reward">
      <BrandText title>Código de acesso</BrandText>
      {code ? <>
        <BrandText>Informe este código no aparelho da criança.</BrandText>
        <Surface><BrandText title>{code.code}</BrandText><BrandText>Válido até: {code.expiresAtLabel}</BrandText></Surface>
        <BrandText>O código é de uso único. Compartilhe apenas com a criança ou responsável autorizado.</BrandText>
        <AccessAction secondary disabled={pending} onPress={() => onRevokeCode(code.id)}>Cancelar código</AccessAction>
      </> : <>
        <BrandText>Gere um código temporário para iniciar o acesso. O servidor determina sua validade.</BrandText>
        <AccessAction disabled={pending} onPress={onGenerate}>Gerar código</AccessAction>
      </>}
    </Surface>
    <Surface>
      <BrandText title>Aparelhos vinculados</BrandText>
      {devicesState === 'loading' && <AccessNotice kind="info">Buscando aparelhos vinculados…</AccessNotice>}
      {devicesState === 'error' && <><AccessNotice kind="error">Não foi possível consultar os aparelhos.</AccessNotice>{onRetryDevices && <AccessAction secondary onPress={onRetryDevices}>Tentar novamente</AccessAction>}</>}
      {devicesState === 'ready' && onRefreshDevices && <AccessAction secondary disabled={pending || devicesRefreshing}
        onPress={onRefreshDevices}>{devicesRefreshing ? 'Atualizando aparelhos…' : 'Atualizar aparelhos'}</AccessAction>}
      {devicesRefreshing && devicesState === 'ready' && <AccessNotice kind="info">Buscando alterações nos aparelhos…</AccessNotice>}
      {devicesState === 'ready' && !devicesRefreshing && devices.length === 0 && <AccessNotice kind="info">Nenhum aparelho vinculado.</AccessNotice>}
      {devices.map(device => <Surface key={device.id}>
        <BrandText title>{device.label}</BrandText>
        <BrandText>Vinculado em: {device.createdAtLabel}</BrandText>
        {device.revokedAtLabel ? <AccessNotice kind="info">Acesso revogado em {device.revokedAtLabel}</AccessNotice> :
          <><BrandText>Acesso ativo</BrandText>
            <AccessAction secondary disabled={pending || devicesRefreshing || Boolean(selected)} onPress={() => onSelectDevice(device.id)}>Revogar acesso de {device.label}</AccessAction></>}
      </Surface>)}
      {selected && <Surface tone="attention">
        <BrandText title>Revogar acesso deste aparelho?</BrandText>
        <BrandText>{selected.label} não poderá mais acessar o perfil. O histórico da criança será mantido.</BrandText>
        <AccessAction disabled={pending || devicesRefreshing} onPress={() => onConfirmRevocation(selected.id)}>Confirmar revogação</AccessAction>
        <AccessAction secondary disabled={pending} onPress={onCancelRevocation}>Manter acesso</AccessAction>
      </Surface>}
    </Surface>
    <Problem errorCode={errorCode} /><Pending pending={pending} />
    <AccessAction secondary disabled={pending} onPress={onBack}>Voltar para família</AccessAction>
  </FrameLayout>;
}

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
