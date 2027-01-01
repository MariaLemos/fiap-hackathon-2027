'use client';
import { createContext,useContext,useEffect,useRef,useState,type PropsWithChildren } from 'react';
import { usePathname } from 'next/navigation';
import { takeInviteCode } from './invite-fragment';

type InviteDraft={code:string;revision:number;ready:boolean};
const InviteFragmentContext=createContext<InviteDraft>({code:'',revision:0,ready:false});

/** Route-local memory above the foreground guard, never storage or query cache. */
export function InviteFragmentProvider({children}:PropsWithChildren){
 const pathname=usePathname();
 const previousPath=useRef<string|undefined>(undefined);
 const [draft,setDraft]=useState<InviteDraft>({code:'',revision:0,ready:false});
 useEffect(()=>{
  const update=()=>{
   const current=window.location.pathname;
   const changed=previousPath.current!==current;
   previousPath.current=current;
   if(current!=='/convite'){
    if(changed)setDraft(before=>({code:'',revision:before.revision+1,ready:false}));
    return;
   }
   const hasFragmentOrQuery=Boolean(window.location.hash||window.location.search);
   if(!hasFragmentOrQuery&&!changed)return;
   const code=takeInviteCode(window.location,window.history);
   // An explicit new, even invalid link retires the previous draft. The clean
   // history event triggered by replaceState cannot reset the captured code.
   setDraft(before=>({code,revision:before.revision+1,ready:true}));
  };
  const discard=()=>{previousPath.current=undefined;setDraft(before=>({code:'',revision:before.revision+1,ready:false}));};
  const onEntryChange=(event:Event)=>{
   // Distinguish an actual history traversal from the replaceState event
   // caused by scrubbing a newly captured fragment.
   const entry=event as Event&{navigationType?:string};
   if(entry.navigationType==='traverse'&&window.location.pathname==='/convite'&&!window.location.hash&&!window.location.search)
    setDraft(before=>({code:'',revision:before.revision+1,ready:true}));
   else update();
  };
  const navigation=(window as Window&{navigation?:EventTarget}).navigation;
  const onPopState=()=>{
   // In browsers without Navigation API, popstate is the traversal signal.
   // A nonempty new fragment is still captured; a scrubbed prior entry is not.
   if(!navigation&&window.location.pathname==='/convite'&&!window.location.hash&&!window.location.search)
    setDraft(before=>({code:'',revision:before.revision+1,ready:true}));
   else update();
  };
  window.addEventListener('hashchange',update);
  window.addEventListener('popstate',onPopState);
  window.addEventListener('pagehide',discard);
  navigation?.addEventListener('currententrychange',onEntryChange);
  update();
  return ()=>{
   window.removeEventListener('hashchange',update);
   window.removeEventListener('popstate',onPopState);
   window.removeEventListener('pagehide',discard);
   navigation?.removeEventListener('currententrychange',onEntryChange);
  };
 },[pathname]);
 return <InviteFragmentContext.Provider value={draft}>{children}</InviteFragmentContext.Provider>;
}
export function useInviteFragment(){return useContext(InviteFragmentContext);}
