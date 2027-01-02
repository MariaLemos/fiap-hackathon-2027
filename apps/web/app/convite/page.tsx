'use client';
import {AccessRouteBoundary,GuardianInviteAcceptanceScreen} from '@hackathon/presentation';
import {useInviteFragment} from './invite-fragment-provider';
import {InviteCaptureProblem} from './invite-capture-problem';
export default function Page(){
 const draft=useInviteFragment();
 return <main><AccessRouteBoundary route="invite-entry">
  {draft.status==='blocked'?<InviteCaptureProblem retry={draft.retry}/>:draft.status==='ready'?<GuardianInviteAcceptanceScreen key={draft.revision} initialToken={draft.code}/>:null}
 </AccessRouteBoundary></main>;
}
