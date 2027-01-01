'use client';
import { createContext,useContext,useCallback,useEffect,useRef,useState,type PropsWithChildren } from 'react';
import { usePathname } from 'next/navigation';
import { takeInviteCode } from './invite-fragment';

type InviteDraft=
 |{status:'idle'|'blocked';revision:number}
 |{status:'ready';code:string;revision:number};
type InviteFragmentValue=InviteDraft&{retry:()=>void};
const InviteFragmentContext=createContext<InviteFragmentValue>({status:'idle',revision:0,retry:()=>{}});

/** Route-local memory above the foreground guard, never storage or query cache. */
export function InviteFragmentProvider({children}:PropsWithChildren){
 const pathname=usePathname();
 const previousPath=useRef<string|undefined>(undefined);
 const capturing=useRef(false),blocked=useRef(false);
 const [draft,setDraft]=useState<InviteDraft>({status:'idle',revision:0});
 const update=useCallback((force=false)=>{
  // Native replaceState can emit a synchronous currententrychange.
  if(capturing.current)return;
  const current=window.location.pathname;
  const changed=previousPath.current!==current;
  previousPath.current=current;
  if(current!=='/convite'){
   if(changed){blocked.current=false;setDraft(before=>({status:'idle',revision:before.revision+1}));}
   return;
  }
  const hasFragmentOrQuery=Boolean(window.location.hash||window.location.search);
  // After a failed scrub, do not repeatedly try the same history entry on
  // duplicate events. Retry reads the current URL, never a cached secret.
  if(!force&&!changed&&(blocked.current||!hasFragmentOrQuery))return;
  capturing.current=true;
  try {
   const result=takeInviteCode(window.location,window.history);
   blocked.current=!result.ok;
   setDraft(before=>result.ok?{status:'ready',code:result.code,revision:before.revision+1}:{status:'blocked',revision:before.revision+1});
  } finally { capturing.current=false; }
 },[]);
 const retry=useCallback(()=>{if(blocked.current&&window.location.pathname==='/convite')update(true);},[update]);
 useEffect(()=>{
  const onUpdate=()=>update();
  const discard=()=>{previousPath.current=undefined;blocked.current=false;setDraft(before=>({status:'idle',revision:before.revision+1}));};
  const cleanTraversal=()=>{previousPath.current='/convite';blocked.current=false;setDraft(before=>({status:'ready',code:'',revision:before.revision+1}));};
  const onEntryChange=(event:Event)=>{
   if(capturing.current)return;
   // Distinguish an actual history traversal from the replaceState event
   // caused by scrubbing a newly captured fragment.
   const entry=event as Event&{navigationType?:string};
   if(entry.navigationType==='traverse'&&window.location.pathname==='/convite'&&!window.location.hash&&!window.location.search)
    cleanTraversal();
   else update();
  };
  const navigation=(window as Window&{navigation?:EventTarget}).navigation;
  const onPopState=()=>{
   if(capturing.current)return;
   // In browsers without Navigation API, popstate is the traversal signal.
   // A nonempty new fragment is still captured; a scrubbed prior entry is not.
   if(!navigation&&window.location.pathname==='/convite'&&!window.location.hash&&!window.location.search)
    cleanTraversal();
   else update();
  };
  window.addEventListener('hashchange',onUpdate);
  window.addEventListener('popstate',onPopState);
  window.addEventListener('pagehide',discard);
  navigation?.addEventListener('currententrychange',onEntryChange);
  update();
  return ()=>{
   window.removeEventListener('hashchange',onUpdate);
   window.removeEventListener('popstate',onPopState);
   window.removeEventListener('pagehide',discard);
   navigation?.removeEventListener('currententrychange',onEntryChange);
  };
 },[pathname,update]);
 return <InviteFragmentContext.Provider value={{...draft,retry}}>{children}</InviteFragmentContext.Provider>;
}
export function useInviteFragment(){return useContext(InviteFragmentContext);}
