'use client';
import {useEffect,useRef,useState} from 'react';
import {AccessRouteBoundary,GuardianInviteAcceptanceScreen} from '@hackathon/presentation';
import {takeInviteCode} from './invite-fragment';
export default function Page() {
  const captured=useRef<{code:string}|undefined>(undefined);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!captured.current) captured.current={code:takeInviteCode(window.location,window.history)};
    setReady(true);
  },[]);
  return <main><AccessRouteBoundary route="invite-entry">{ready&&<GuardianInviteAcceptanceScreen initialToken={captured.current?.code}/>}</AccessRouteBoundary></main>;
}
