'use client';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AccessAction,AccessField,AccessPanel,BrandText,ScreenFrame,Surface } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { emailSchema,acceptSchema,type AcceptInput } from './invite-schema';
import { useInviteField } from './use-invite-field';
import { useAction } from './use-invite-action';
import { Problem } from './problem';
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
