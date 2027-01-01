'use client';
import {AccessRouteBoundary,GuardianInviteAcceptanceScreen} from '@hackathon/presentation';
import {useInviteFragment} from './invite-fragment-provider';
export default function Page(){
 const draft=useInviteFragment();
 return <main><AccessRouteBoundary route="invite-entry">{draft.ready&&<GuardianInviteAcceptanceScreen key={draft.revision} initialToken={draft.code}/>}</AccessRouteBoundary></main>;
}
