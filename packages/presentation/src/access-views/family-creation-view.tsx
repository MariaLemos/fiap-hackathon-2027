'use client';
import { AccessAction,AccessField,BrandText,Surface,type FieldControl } from '@hackathon/ui';
import type { Frame,FormAction } from './access-view-types';
import { FrameLayout } from './frame-layout';
import { Problem } from './problem';
import { Pending } from './pending';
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

