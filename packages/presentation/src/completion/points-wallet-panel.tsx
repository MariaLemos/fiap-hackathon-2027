'use client';
import type { ReactNode } from 'react';
import { useFamilyAccess } from '../family-access-provider';
import { PointsWalletScope } from './points-wallet-scope';
export function PointsWalletPanel({familyId,childId,timezone,renderAuthorized}:{familyId:string;childId:string;timezone?:string;renderAuthorized?:(panel:ReactNode,balance:string|undefined)=>ReactNode}){
 const {state,epoch,taskCompletion}=useFamilyAccess();
 const context=state.status==='ready'?state.context:null;
 const allowed=context?.kind==='child'?context.profile.id===childId&&context.family.id===familyId:
  context?.kind==='guardian'&&context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===childId));
 const profileId=context?.kind==='child'||context?.kind==='guardian'?context.profile.id:undefined;
 if(!allowed||!taskCompletion||!profileId)return null;
 return <PointsWalletScope key={epoch+':'+profileId+':'+familyId+':'+childId} epoch={epoch} profileId={profileId} familyId={familyId} childId={childId} timezone={timezone} guardian={context?.kind==='guardian'} taskCompletion={taskCompletion} renderAuthorized={renderAuthorized}/>;
}
