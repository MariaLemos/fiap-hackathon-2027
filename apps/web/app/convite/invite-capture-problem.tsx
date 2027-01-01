'use client';
import {useEffect,useRef} from 'react';
import {AccessNotice,AccessPanel,BrandText,Button,ScreenFrame} from '@hackathon/ui';

export function InviteCaptureProblem({retry}:{retry:()=>void}){
 const button=useRef<{focus?:()=>void}|null>(null);
 useEffect(()=>{button.current?.focus?.();},[]);
 return <ScreenFrame logo={<BrandText>CresceDia</BrandText>} compact><AccessPanel>
  <BrandText title>Não foi possível abrir o convite com segurança.</BrandText>
  <AccessNotice kind="error">Não conseguimos remover o código do endereço. Não compartilhe o endereço desta aba. Tente novamente ou feche esta aba e reabra o convite recebido.</AccessNotice>
  <Button onPress={retry} testID="invite-capture-retry" focusRef={node=>{button.current=node as typeof button.current;}}>Tentar novamente</Button>
 </AccessPanel></ScreenFrame>;
}
