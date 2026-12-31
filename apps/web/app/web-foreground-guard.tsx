'use client';
import { useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import { flushSync } from 'react-dom';
import { BrandButton } from '@hackathon/ui';
import { useFamilyAccess, authorizationFreshnessMs, isFreshAuthorization } from '@hackathon/presentation';

// A visibility transition does not relinquish this document's exclusive tab
// namespace. Each new private authorization must be fresh at delivery and
// acceptance, and on a stale return it must also have started after the fence.
export function WebForegroundGuard({ children }: PropsWithChildren) {
  const { state, epoch, verifiedAt, verifiedReceivedAt, verifiedAttempt, verifying, latestVerificationAttempt, refreshForeground } = useFamilyAccess();
  const hadHidden = useRef(false);
  const [verificationFence, setVerificationFence] = useState<number>();
  const fenceRef = useRef<number|undefined>(undefined);
  // Remember acceptance by epoch and attempt, not by age on every rerender.
  // This preserves the existing active-session polling/short-return behavior.
  const [accepted,setAccepted]=useState<{epoch:number;attempt:number}>();
  const [rejectedAttempt,setRejectedAttempt]=useState<number>();
  const privateContext = state.status === 'ready' &&
    (state.context.kind === 'guardian' || state.context.kind === 'unbound-guardian' || state.context.kind === 'child');
  const acceptedEpoch=accepted?.epoch===epoch;
  const acceptedCurrent=acceptedEpoch&&accepted?.attempt===verifiedAttempt;
  const afterFence=verificationFence===undefined||verifiedAttempt>verificationFence;
  const candidateFresh=rejectedAttempt!==verifiedAttempt&&isFreshAuthorization(verifiedAt,verifiedReceivedAt,Date.now());
  // Preserve the focused DOM only for an already accepted epoch with no
  // outstanding return fence and a fresh new candidate. Initial/fenced
  // authorization still waits for layout acceptance before exposure.
  const keepFreshSameEpoch=acceptedEpoch&&verificationFence===undefined&&candidateFresh;
  const concealed=privateContext&&(!afterFence||(!acceptedCurrent&&!keepFreshSameEpoch));
  const expired=concealed&&afterFence&&!acceptedCurrent&&!candidateFresh;
  // Check again in the layout phase before paint. A delayed render or a
  // clock rollback cannot turn a rejected response into a new authorization.
  useLayoutEffect(()=>{
    if(!privateContext||!afterFence||acceptedCurrent||rejectedAttempt===verifiedAttempt)return;
    if(!candidateFresh||!isFreshAuthorization(verifiedAt,verifiedReceivedAt,Date.now())){
      setRejectedAttempt(verifiedAttempt);
      return;
    }
    setAccepted({epoch,attempt:verifiedAttempt});
    if(fenceRef.current!==undefined&&verifiedAttempt>fenceRef.current){
      fenceRef.current=undefined;
      setVerificationFence(undefined);
    }
  },[privateContext,afterFence,acceptedCurrent,rejectedAttempt,candidateFresh,verifiedAt,verifiedReceivedAt,verifiedAttempt,epoch]);
  // Stable listener reads most recent committed scope and synchronous fence.
  const current = useRef({status:state.status,privateContext,concealed,verifiedAt,verifiedAttempt,latestVerificationAttempt,refreshForeground});
  useLayoutEffect(() => {
    current.current={status:state.status,privateContext,concealed,verifiedAt,verifiedAttempt,latestVerificationAttempt,refreshForeground};
  }, [state.status,privateContext,concealed,verifiedAt,verifiedAttempt,latestVerificationAttempt,refreshForeground]);
  useEffect(() => {
    if (document.visibilityState !== 'visible') hadHidden.current = true;
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') { hadHidden.current = true; return; }
      if (!hadHidden.current) return;
      hadHidden.current = false;
      const scope=current.current;
      const age = Date.now() - scope.verifiedAt;
      const alreadyConcealed = fenceRef.current !== undefined && scope.verifiedAttempt <= fenceRef.current;
      const unresolved = scope.status !== 'ready';
      if (unresolved || (scope.privateContext && (scope.concealed || alreadyConcealed || age < 0 || age >= authorizationFreshnessMs))) {
        const fence = scope.latestVerificationAttempt();
        fenceRef.current=fence;
        flushSync(() => setVerificationFence(fence));
      } else {
        fenceRef.current=undefined;
        setVerificationFence(undefined);
      }
      // Cancel even a no-cache initial pending authorization before a new check.
      void scope.refreshForeground();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);
  return <>
    {concealed && (expired&&!verifying?
      <div role="alert" style={{padding:16}}>
        <p>Não foi possível verificar o acesso com segurança.</p>
        <BrandButton onPress={()=>{void refreshForeground();}}>Tentar novamente</BrandButton>
      </div>:<div role="status" style={{ padding: 16 }}>Verificando acesso…</div>)}
    <div style={{ display: concealed ? 'none' : 'contents' }}>{(!concealed||acceptedEpoch)&&children}</div>
  </>;
}
