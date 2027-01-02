import { useEffect,useRef } from 'react';
import { AccessNotice,brand,Button,Card,Heading,RoutineRow,RoutineText } from '@hackathon/ui';
import { formatPoints } from '../completion/points-history-format';

export function RewardRedeemConfirmation({title,cost,childName,unknown,pending,notice,focusOnOpen=false,onConfirm,onCancel}:{
 title:string;cost:string;childName:string;unknown:boolean;pending:boolean;notice?:string;focusOnOpen?:boolean;
 onConfirm:()=>void;onCancel:()=>void;
}){
 const confirmRef=useRef<{focus?:()=>void}|null>(null);
 useEffect(()=>{if(focusOnOpen&&typeof document!=='undefined')confirmRef.current?.focus?.();},[focusOnOpen]);
 return <Card testID="reward-redeem-confirmation" gap={12}>
  <Heading size={20} level={2} programmaticFocus>{unknown?'Resgate pendente de confirmação':'Confirmar resgate'}</Heading>
  <RoutineText>{title}</RoutineText>
  <RoutineText bold color={brand.primary}>{formatPoints(cost)} pontos · {childName}</RoutineText>
  {unknown&&<AccessNotice kind="info">A conexão foi interrompida. Consultar repete somente esta operação: se ainda não foi concluída, pode confirmar o resgate original.</AccessNotice>}
  {notice&&<AccessNotice kind="error">{notice}</AccessNotice>}
  <RoutineRow gap={8} wrap>
   <Button variant="primary" flex disabled={pending} focusRef={instance=>{confirmRef.current=instance as {focus?:()=>void}|null;}} onPress={onConfirm} testID="confirm-reward-redemption">
     {pending?'Consultando…':unknown?'Consultar resgate':'Resgatar'}
   </Button>
   <Button variant="secondary" flex disabled={pending} onPress={onCancel}>{unknown?'Voltar':'Cancelar'}</Button>
  </RoutineRow>
 </Card>;
}
