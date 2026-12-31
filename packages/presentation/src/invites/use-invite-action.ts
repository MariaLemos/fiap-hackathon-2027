'use client';
import { useState,useRef,useEffect } from 'react';
import type { AccessError,Result } from '@hackathon/core';
export function useAction() {
  const [pending,setPending]=useState(false),[error,setError]=useState<AccessError>();
  const busy=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  async function run<T>(op:()=>Promise<Result<T>>,done:(data:T)=>void) {
    if(busy.current)return;
    busy.current=true;setPending(true);setError(undefined);
    try{const result=await op();if(mounted.current){if(result.ok)done(result.data);else setError(result.error);}}
    catch{if(mounted.current)setError('unavailable');}
    finally{busy.current=false;if(mounted.current)setPending(false);}
  }
  return {run,pending,error,setError};
}
