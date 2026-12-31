'use client';
import { useState } from 'react';
import { AccessAction,AccessNotice,AccessPanel,BrandText,ScreenFrame } from '@hackathon/ui';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation } from '../navigation';
import { Coordination } from './coordination';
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
