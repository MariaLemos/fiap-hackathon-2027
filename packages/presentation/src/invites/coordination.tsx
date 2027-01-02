'use client';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { GuardianInvitePort,FamilySummary } from '@hackathon/core';
import { AccessAction,AccessField,AccessNotice,AccessPanel,BrandText,Feedback,ScreenFrame,Surface,RoutineColumns,RoutineFlex,useRoutineWide } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { emailSchema } from './invite-schema';
import { useInviteField } from './use-invite-field';
import { useAction } from './use-invite-action';
import { Problem } from './problem';
export function Coordination({family,port}:{family:FamilySummary;port:GuardianInvitePort}){
  const {epoch,refresh}=useFamilyAccess(),nav=useAppNavigation(),client=useQueryClient();
  const queryKey=['guardian-coordination',epoch,family.id] as const;
  const list=useQuery({queryKey,queryFn:async()=>{const result=await port.listGuardianInvites({familyId:family.id});if(!result.ok)throw Error(result.error);return result.data;},staleTime:0,gcTime:0});
  const action=useAction();
  const form=useForm({resolver:zodResolver(emailSchema),defaultValues:{email:''}});
  const recipient=useInviteField(form.control,'email');
  const [confirm,setConfirm]=useState<{kind:'invite'|'member';id:string;label:string}>();
  const [notice,setNotice]=useState('');
  function update(){void client.invalidateQueries({queryKey,exact:true});}
  const sendInvite=()=>{void form.handleSubmit(value=>action.run(()=>port.issueGuardianInvite({familyId:family.id,email:value.email}),data=>{form.reset();setNotice(data.delivery==='sent'?'Convite enviado. O acesso só será liberado quando aceito.':'Convite registrado. O envio ainda não foi confirmado.');update();}))();};
  const statusLabel={pending:'Aguardando aceite',accepted:'Aceito',revoked:'Revogado',expired:'Expirado'};
  const wide=useRoutineWide();
  const deliveryLabel={pending:'Envio pendente',sent:'Envio registrado',failed:'Envio falhou'};
  return <ScreenFrame logo={nav.logo}><AccessPanel wide>
    <BrandText title>Responsáveis de {family.name}</BrandText>
    <BrandText>Responsáveis com acesso ativo têm as mesmas permissões. Convide uma pessoa com sua própria conta.</BrandText>
    <Surface><AccessField label="E-mail do novo responsável" kind="email" field={recipient} disabled={action.pending} testID="invite-email" required onSubmit={sendInvite}
      inlineAction={wide} inputMaxWidth={560} trailingAction={<AccessAction disabled={action.pending} onPress={sendInvite} testID="invite-send">Enviar convite</AccessAction>}/>
      <Problem error={action.error}/>{notice?<AccessNotice kind="info">{notice}</AccessNotice>:null}
    </Surface>
    {list.isError?<AccessNotice kind="error">Não foi possível consultar responsáveis. Atualize e tente novamente.</AccessNotice>:!list.data?<Feedback state="loading"/>:
    <RoutineColumns wide={wide} testID="coordination-lists">
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><Surface tone="support"><BrandText title level={2} size={20}>Responsáveis ativos</BrandText>
        {list.data.members.map(member=><Surface key={member.id}><BrandText>{member.displayName}{member.isSelf?' (você)':''}</BrandText>
          {list.data.members.length>1&&<AccessAction secondary disabled={action.pending} onPress={()=>setConfirm({kind:'member',id:member.id,label:member.displayName})}>Remover acesso de {member.displayName}</AccessAction>}</Surface>)}
        {list.data.members.length===1&&<BrandText>É necessário manter pelo menos um responsável ativo.</BrandText>}
      </Surface></RoutineFlex>
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><Surface><BrandText title level={2} size={20}>Convites</BrandText>{list.data.invitations.length===0&&<BrandText>Nenhum convite registrado.</BrandText>}
        {list.data.invitations.map(invitation=><Surface key={invitation.id}><BrandText>{invitation.email}</BrandText><BrandText>{statusLabel[invitation.status]} · {deliveryLabel[invitation.delivery]}</BrandText>
          {(invitation.status==='pending'||invitation.status==='expired')&&<>
            <AccessAction secondary disabled={action.pending} onPress={()=>{void action.run(()=>port.resendGuardianInvite({familyId:family.id,invitationId:invitation.id}),data=>{setNotice(data.delivery==='sent'?'Novo envio registrado. O código anterior deixou de valer.':'Envio não confirmado.');update();});}}>Reenviar convite para {invitation.email}</AccessAction>
            <AccessAction secondary disabled={action.pending} onPress={()=>setConfirm({kind:'invite',id:invitation.id,label:invitation.email})}>Revogar convite de {invitation.email}</AccessAction>
          </>}
        </Surface>)}
      </Surface></RoutineFlex>
    </RoutineColumns>}
    {confirm&&<Surface tone="support"><BrandText title level={2} size={20}>Confirme a alteração</BrandText><BrandText>{confirm.kind==='member'?'Remover acesso de ':'Revogar convite de '}{confirm.label}?</BrandText>
      <AccessAction disabled={action.pending} onPress={()=>{const target=confirm;void action.run(()=>target.kind==='member'?port.revokeGuardianMembership({familyId:family.id,membershipId:target.id}):port.revokeGuardianInvite({familyId:family.id,invitationId:target.id}),()=>{setConfirm(undefined);setNotice('Acesso atualizado.');update();void refresh();});}}>Confirmar alteração</AccessAction>
      <AccessAction secondary disabled={action.pending} onPress={()=>setConfirm(undefined)}>Cancelar alteração</AccessAction>
    </Surface>}
    <RoutineColumns wide={wide} testID="coordination-footer-actions">
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><AccessAction secondary onPress={()=>{void list.refetch();}} disabled={list.isFetching||action.pending} testID="coordination-refresh">Atualizar responsáveis e convites</AccessAction></RoutineFlex>
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><AccessAction secondary onPress={()=>nav.replace(routes.settings)} testID="coordination-back">Voltar para configurações</AccessAction></RoutineFlex>
    </RoutineColumns>
  </AccessPanel></ScreenFrame>;
}
