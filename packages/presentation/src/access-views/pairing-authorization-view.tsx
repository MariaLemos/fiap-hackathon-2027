'use client';
import { AccessAction,AccessNotice,BrandText,Surface,useRoutineWide,RoutineColumns,RoutineFlex } from '@hackathon/ui';
import type { Frame,ActionState,PairingCodeView,DeviceView } from './access-view-types';
import { FrameLayout } from './frame-layout';
import { Problem } from './problem';
import { Pending } from './pending';
export function PairingAuthorizationView({ logo, childName, code, devices, selectedAccessId, pending = false, errorCode,
  onGenerate, onRevokeCode, onSelectDevice, onConfirmRevocation, onCancelRevocation, onBack, devicesState = 'ready', onRetryDevices, devicesRefreshing = false, onRefreshDevices }: Frame & ActionState & {
  childName: string; code?: PairingCodeView; devices: readonly DeviceView[]; selectedAccessId?: string;
  onGenerate: () => void; onRevokeCode: (codeId: string) => void;
  onSelectDevice: (accessId: string) => void; onConfirmRevocation: (accessId: string) => void;
  onCancelRevocation: () => void; onBack: () => void; devicesState?: 'ready' | 'loading' | 'error'; onRetryDevices?: () => void; devicesRefreshing?: boolean; onRefreshDevices?: () => void;
}) {
  const wide=useRoutineWide();
  const selected = devices.find(d => d.id === selectedAccessId && d.revokedAtLabel === null);
  return <FrameLayout logo={logo} wide>
    <BrandText title>Acesso de {childName}</BrandText>
    <BrandText>Autorize um aparelho para que a criança entre apenas no próprio perfil.</BrandText>
    <RoutineColumns wide={wide}><RoutineFlex><Surface tone="reward">
      <BrandText title level={2} size={20}>Código de acesso</BrandText>
      {code ? <>
        <BrandText>Informe este código no aparelho da criança.</BrandText>
        <Surface><BrandText title level={3}>{code.code}</BrandText><BrandText>Válido até: {code.expiresAtLabel}</BrandText></Surface>
        <BrandText>O código é de uso único. Compartilhe apenas com a criança ou responsável autorizado.</BrandText>
        <AccessAction secondary disabled={pending} onPress={() => onRevokeCode(code.id)}>Cancelar código</AccessAction>
      </> : <>
        <BrandText>Gere um código temporário para iniciar o acesso. O servidor determina sua validade.</BrandText>
        <AccessAction disabled={pending} onPress={onGenerate}>Gerar código</AccessAction>
      </>}
    </Surface></RoutineFlex>
    <RoutineFlex><Surface>
      <BrandText title level={2} size={20}>Aparelhos vinculados</BrandText>
      {devicesState === 'loading' && <AccessNotice kind="info">Buscando aparelhos vinculados…</AccessNotice>}
      {devicesState === 'error' && <><AccessNotice kind="error">Não foi possível consultar os aparelhos.</AccessNotice>{onRetryDevices && <AccessAction secondary onPress={onRetryDevices}>Tentar novamente</AccessAction>}</>}
      {devicesState === 'ready' && onRefreshDevices && <AccessAction secondary disabled={pending || devicesRefreshing}
        onPress={onRefreshDevices}>{devicesRefreshing ? 'Atualizando aparelhos…' : 'Atualizar aparelhos'}</AccessAction>}
      {devicesRefreshing && devicesState === 'ready' && <AccessNotice kind="info">Buscando alterações nos aparelhos…</AccessNotice>}
      {devicesState === 'ready' && !devicesRefreshing && devices.length === 0 && <AccessNotice kind="info">Nenhum aparelho vinculado.</AccessNotice>}
      {devices.map(device => <Surface key={device.id}>
        <BrandText title level={2} size={20}>{device.label}</BrandText>
        <BrandText>Vinculado em: {device.createdAtLabel}</BrandText>
        {device.revokedAtLabel ? <AccessNotice kind="info">Acesso revogado em {device.revokedAtLabel}</AccessNotice> :
          <><BrandText>Acesso ativo</BrandText>
            <AccessAction secondary disabled={pending || devicesRefreshing || Boolean(selected)} onPress={() => onSelectDevice(device.id)}>Revogar acesso de {device.label}</AccessAction></>}
      </Surface>)}
      {selected && <Surface tone="attention">
        <BrandText title level={2} size={20}>Revogar acesso deste aparelho?</BrandText>
        <BrandText>{selected.label} não poderá mais acessar o perfil. O histórico da criança será mantido.</BrandText>
        <AccessAction disabled={pending || devicesRefreshing} onPress={() => onConfirmRevocation(selected.id)}>Confirmar revogação</AccessAction>
        <AccessAction secondary disabled={pending} onPress={onCancelRevocation}>Manter acesso</AccessAction>
      </Surface>}
    </Surface></RoutineFlex></RoutineColumns>
    <Problem errorCode={errorCode} /><Pending pending={pending} />
    <AccessAction secondary disabled={pending} onPress={onBack}>Voltar para família</AccessAction>
  </FrameLayout>;
}

