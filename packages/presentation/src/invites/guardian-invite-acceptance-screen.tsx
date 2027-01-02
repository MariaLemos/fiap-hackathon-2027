'use client';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AccessAction,AccessField,AccessPanel,BrandText,ScreenFrame,Surface } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { emailSchema,acceptSchema,type AcceptInput } from './invite-schema';
import { useInviteField } from './use-invite-field';
import { useAction } from './use-invite-action';
import { Problem } from './problem';
export function GuardianInviteAcceptanceScreen({initialToken=''}:{initialToken?:string}={}){
  const {state,guardianInvites,signOut}=useFamilyAccess(),nav=useAppNavigation();
  const action=useAction();
  const [switching,setSwitching]=useState(false);
  const busy=action.pending||switching||state.status!=='ready';
  const context=state.status==='ready'?state.context:null;
  const needsLogin=context?.kind!=='guardian'&&context?.kind!=='unbound-guardian';
  const form=useForm<AcceptInput>({resolver:zodResolver(acceptSchema),defaultValues:{token:initialToken,displayName:'',email:'',password:''},mode:'onTouched'});
  const code=useInviteField(form.control,'token'),name=useInviteField(form.control,'displayName'),email=useInviteField(form.control,'email'),password=useInviteField(form.control,'password');
  useEffect(()=>{
    if(busy)return;
    if(action.error==='invalid_code'){
      form.setError('token',{type:'server',message:"Não foi possível aceitar este convite. Confira o código, o e-mail confirmado e se o convite ainda está válido."});
      form.setFocus('token');
    } else if(action.error==='invalid_credentials'&&needsLogin){
      form.setError('password',{type:'server',message:'E-mail ou senha incorretos. Use a conta que recebeu o convite.'});
      form.setFocus('password');
    }
  },[action.error,busy,needsLogin,form.setError,form.setFocus]);
  const switchAccount=async()=>{
    if(busy)return; setSwitching(true); action.setError(undefined);
    form.setValue('email',''); form.setValue('password','');
    try { await signOut(); } finally { setSwitching(false); }
  };
  const submit=()=>{if(busy)return;void form.handleSubmit(value=>{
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
      {!needsLogin&&<><BrandText>{context?.kind==='guardian'?'Conta conectada: '+context.profile.displayName:context?.kind==='unbound-guardian'&&context.accountEmail?'Conta conectada: '+context.accountEmail:'Conta de responsável conectada (e-mail não verificado nesta tela)'}</BrandText><BrandText>{context?.kind==='unbound-guardian'&&!context.accountEmail?'Se não puder identificar esta conta, use outra conta e entre com o e-mail do convite.':'Confirme que esta é a conta que recebeu o convite.'}</BrandText><AccessAction secondary disabled={busy} onPress={()=>{void switchAccount();}}>Usar outra conta</AccessAction></>}
      {needsLogin&&<><AccessField label="E-mail do convite" testID="accept-email" kind="email" field={email} required disabled={busy}/><AccessField label="Senha" testID="accept-password" kind="password" field={password} required disabled={busy}/></>}
      <AccessField label="Seu nome" testID="accept-name" field={name} required disabled={busy}/>
      <AccessField label="Código do convite" testID="accept-code" kind="invitation-code" field={code} required hint="Se não estiver preenchido, copie o código completo recebido no e-mail." disabled={busy} onSubmit={submit}/>
      <Problem error={action.error==='invalid_code'||action.error==='invalid_credentials'?undefined:action.error}/>
      <AccessAction testID="invite-accept-submit" disabled={busy} onPress={submit}>{action.pending?'Aguarde…':'Confirmar aceite'}</AccessAction>
      {needsLogin&&<AccessAction secondary disabled={busy} onPress={()=>nav.replace(routes.signup)}>Criar conta e confirmar e-mail</AccessAction>}
      <AccessAction secondary disabled={busy} onPress={()=>nav.replace(context?.kind==='guardian'||context?.kind==='unbound-guardian'?routes.family:routes.login)}>Voltar</AccessAction>
    </Surface>
  </AccessPanel></ScreenFrame>;
}
