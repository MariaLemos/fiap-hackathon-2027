'use client';
import { useRef,useState } from 'react';
import type { AccessError,Result } from '@hackathon/core';
export function useEditorSubmit<T,O>(execute:(draft:T)=>Promise<Result<O>>,onSaved:()=>void){
 const busy=useRef(false);const [pending,setPending]=useState(false),[error,setError]=useState<AccessError>(),[invalid,setInvalid]=useState(false);
 const submit=async(draft:T,valid:boolean)=>{if(busy.current)return;if(!valid){setInvalid(true);return;}busy.current=true;setPending(true);setInvalid(false);setError(undefined);
  try{const result=await execute(draft);if(result.ok)onSaved();else setError(result.error);}catch{setError('unavailable');}finally{busy.current=false;setPending(false);}};
 return {pending,error,invalid,setInvalid,submit};
}
