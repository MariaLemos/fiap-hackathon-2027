'use client';
import { useState } from 'react';
import { Button,RoutineStack } from '@hackathon/ui';
import { PointsHistoryList } from './points-history-list';
export function PointsHistoryPanel({familyId,childId,profileId,timezone,onHardDenial}:{familyId:string;childId:string;profileId:string;timezone?:string;onHardDenial:()=>void}){
 const [open,setOpen]=useState(false);
 return <RoutineStack gap={8}>
  <Button variant="secondary" expanded={open} testID="points-history-toggle" onPress={()=>setOpen(value=>!value)}>Histórico de pontos</Button>
  {open&&<PointsHistoryList familyId={familyId} childId={childId} profileId={profileId} timezone={timezone} onHardDenial={onHardDenial}/>}
 </RoutineStack>;
}
