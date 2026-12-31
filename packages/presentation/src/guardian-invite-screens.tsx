'use client';
import { useState, useRef, useEffect } from 'react';
import { useForm, useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccessError, GuardianInvitePort, FamilySummary, Result } from '@hackathon/core';
import { AccessAction, AccessField, AccessNotice, AccessPanel, BrandText, Feedback, ScreenFrame, Surface, RoutineColumns, RoutineFlex, useRoutineWide, type FieldControl } from '@hackathon/ui';
import { useFamilyAccess } from './family-access-provider';
import { useAppNavigation, routes } from './navigation';
import { accessErrorMessage } from './family-access-views';
const emailSchema=z.object({email:z.string().trim().email('Informe um e-mail válido.').max(254)});
const acceptSchema=z.object({token:z.string().trim().regex(/^[0-9a-f]{64}$/,'Informe o código completo do convite.'),displayName:z.string().trim().min(1,'Informe seu nome.').max(100),email:z.string(),password:z.string()});
type AcceptInput=z.infer<typeof acceptSchema>;
function useInviteField<T extends FieldValues>(control:Control<T>,name:FieldPath<T>):FieldControl {
  const {field:f,fieldState}=useController({control,name});
  return {value:String(f.value??''),onChange:f.onChange,onBlur:f.onBlur,inputRef:f.ref,error:fieldState.error?.message};
}
function useAction() {
  const [pending,setPending]=useState(false),[error,setError]=useState<AccessError>();
  const busy=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function run<T>(op:()=>Promise<Result<T>>,done:(data:T)=>void) {
    if(busy.current)return;
    busy.current=true;setPending(true);setError(undefined);
    try{const result=await op();if(mounted.current){if(result.ok)done(result.data);else setError(result.error);}}
    catch{if(mounted.current)setError('unavailable');}
    finally{busy.current=false;if(mounted.current)setPending(false);}
  }
  return {run,pending,error,setError};
}
function Problem({error}:{error?:AccessError}){return error?<AccessNotice kind="error">{error==='invalid_code'?'Não foi possível aceitar este convite. Confira o código, o e-mail confirmado e se o convite ainda está válido.':accessErrorMessage(error)}</AccessNotice>:null;}
function Coordination({family,port}:{family:FamilySummary;port:GuardianInvitePort}){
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
    <Surface><AccessField label="E-mail do novo responsável" kind="email" field={recipient} disabled={action.pending} testID="invite-email" required onSubmit={sendInvite}/>
      <AccessAction disabled={action.pending} onPress={sendInvite}>Enviar convite</AccessAction>
      <Problem error={action.error}/>{notice?<AccessNotice kind="info">{notice}</AccessNotice>:null}
    </Surface>
    <AccessAction secondary onPress={()=>{void list.refetch();}} disabled={list.isFetching||action.pending}>Atualizar responsáveis e convites</AccessAction>
    {list.isError?<AccessNotice kind="error">Não foi possível consultar responsáveis. Atualize e tente novamente.</AccessNotice>:!list.data?<Feedback state="loading"/>:
    <RoutineColumns wide={wide}>
      <RoutineFlex><Surface tone="support"><BrandText title level={2} size={20}>Responsáveis ativos</BrandText>
        {list.data.members.map(member=><Surface key={member.id}><BrandText>{member.displayName}{member.isSelf?' (você)':''}</BrandText>
          {list.data.members.length>1&&<AccessAction secondary disabled={action.pending} onPress={()=>setConfirm({kind:'member',id:member.id,label:member.displayName})}>Remover acesso de {member.displayName}</AccessAction>}</Surface>)}
        {list.data.members.length===1&&<BrandText>É necessário manter pelo menos um responsável ativo.</BrandText>}
      </Surface></RoutineFlex>
      <RoutineFlex><Surface><BrandText title level={2} size={20}>Convites</BrandText>{list.data.invitations.length===0&&<BrandText>Nenhum convite registrado.</BrandText>}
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
    <AccessAction secondary onPress={()=>nav.replace(routes.settings)}>Voltar para configurações</AccessAction>
  </AccessPanel></ScreenFrame>;
}
export function GuardianCoordinationScreen(){
  const {state,guardianInvites,epoch}=useFamilyAccess(),nav=useAppNavigation();
  const [selected,setSelected]=useState<string>();
  const context=state.status==='ready'?state.context:null;
  if(context?.kind!=='guardian')return null;
  if(!guardianInvites)return <ScreenFrame logo={nav.logo}><AccessNotice kind="error">Não foi possível carregar os convites.</AccessNotice></ScreenFrame>;
  const family=context.families.length===1?context.families[0]:context.families.find(f=>f.id===selected);
  if(family)return <Coordination key={epoch+':'+family.id} family={family} port={guardianInvites}/>;
  return <ScreenFrame logo={nav.logo}><AccessPanel><BrandText title>Escolha a família</BrandText>{context.families.map(f=><AccessAction key={f.id} onPress={()=>setSelected(f.id)}>{f.name}</AccessAction>)}</AccessPanel></ScreenFrame>;
}
export function GuardianInviteAcceptanceScreen(){
  const {state,guardianInvites}=useFamilyAccess(),nav=useAppNavigation();
  const action=useAction();
  const context=state.status==='ready'?state.context:null;
  const needsLogin=context?.kind!=='guardian'&&context?.kind!=='unbound-guardian';
  const form=useForm<AcceptInput>({resolver:zodResolver(acceptSchema),defaultValues:{token:'',displayName:'',email:'',password:''},mode:'onTouched'});
  const code=useInviteField(form.control,'token'),name=useInviteField(form.control,'displayName'),email=useInviteField(form.control,'email'),password=useInviteField(form.control,'password');
  useEffect(()=>{
    if(action.error==='invalid_code'&&!action.pending){
      form.setError('token',{type:'server',message:"Não foi possível aceitar este convite. Confira o código, o e-mail confirmado e se o convite ainda está válido."});
      form.setFocus('token');
    }
  },[action.error,action.pending,form.setError,form.setFocus]);
  const submit=()=>{void form.handleSubmit(value=>{
    if(!guardianInvites){action.setError('unavailable');return;}
    if(needsLogin){
      const invalidEmail=!emailSchema.safeParse({email:value.email}).success;
      const invalidPassword=value.password.length<6||value.password.length>1024;
      if(invalidEmail)form.setError('email',{type:'manual',message:'Informe um e-mail válido.'});
      if(invalidPassword)form.setError('password',{type:'manual',message:'Informe uma senha de pelo menos 6 caracteres.'});
      if(invalidEmail||invalidPassword){form.setFocus(invalidEmail?'email':'password');return;}
    }
    return action.run(()=>guardianInvites.acceptGuardianInvite({token:value.token,displayName:value.displayName,...(needsLogin?{credentials:{email:value.email,password:value.password}}:{})}),()=>{form.reset();nav.replace(routes.family);});
  })();};
  return <ScreenFrame logo={nav.logo}><AccessPanel><BrandText title>Aceitar convite</BrandText>
    <BrandText>Use o código recebido por e-mail. Apenas o destinatário com e-mail confirmado pode aceitar.</BrandText>
    <Surface>
      {needsLogin&&<><AccessField label="E-mail do convite" testID="accept-email" kind="email" field={email} required disabled={action.pending}/><AccessField label="Senha" testID="accept-password" kind="password" field={password} required disabled={action.pending}/></>}
      <AccessField label="Seu nome" testID="accept-name" field={name} required disabled={action.pending}/>
      <AccessField label="Código do convite" testID="accept-code" kind="code" field={code} required hint="Cole o código completo recebido no e-mail." disabled={action.pending} onSubmit={submit}/>
      <Problem error={action.error==='invalid_code'?undefined:action.error}/>
      <AccessAction testID="invite-accept-submit" disabled={action.pending} onPress={submit}>{action.pending?'Aguarde…':'Confirmar aceite'}</AccessAction>
      {needsLogin&&<AccessAction secondary disabled={action.pending} onPress={()=>nav.replace(routes.signup)}>Criar conta e confirmar e-mail</AccessAction>}
      <AccessAction secondary disabled={action.pending} onPress={()=>nav.replace(context?.kind==='guardian'||context?.kind==='unbound-guardian'?routes.family:routes.login)}>Voltar</AccessAction>
    </Surface>
  </AccessPanel></ScreenFrame>;
}
