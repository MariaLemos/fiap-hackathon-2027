'use client';
import { useLayoutEffect,useRef,useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AccessError,OccurrenceSummary } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
export const batchLimit=50;
export type BatchItem={task:OccurrenceSummary&{attemptId:string};childId:string;childName:string};
export type BatchOutcome='confirmed'|'failed'|'changed'|'unknown'|'unavailable-access';
export type BatchResult={item:BatchItem;outcome:BatchOutcome;error?:AccessError};
const key=(item:BatchItem)=>item.task.id+':'+item.task.attemptId;

/** Per-item RPCs are deliberately independent; never retry an ambiguous mutation automatically. */
export function useBatchApproval({items,familyId,profileId,weekStart}:{items:BatchItem[];familyId:string;profileId:string;weekStart:string}){
 const access=useFamilyAccess(),client=useQueryClient();
 const [selected,setSelected]=useState<string[]>([]),[results,setResults]=useState<BatchResult[]>([]),[busy,setBusy]=useState(false);
 const [progress,setProgress]=useState<{processed:number;total:number;mode:'approval'|'verify'}>();
 const mounted=useRef(false),locked=useRef(false),live=useRef({access,items,familyId,profileId,weekStart});
 useLayoutEffect(()=>{live.current={access,items,familyId,profileId,weekStart};},[access,items,familyId,profileId,weekStart]);
 useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const authorized=(item:BatchItem,epoch:number)=>{
  const now=live.current;
  return mounted.current&&now.access.active&&now.access.epoch===epoch&&now.familyId===familyId&&now.profileId===profileId&&now.weekStart===weekStart&&
   now.access.state.status==='ready'&&now.access.state.context.kind==='guardian'&&now.access.state.context.profile.id===profileId&&
   now.access.state.context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===item.childId));
 };
 const distinct=[...new Map(items.map(item=>[key(item),item])).values()];
 const visible=distinct.filter(item=>access.active&&access.state.status==='ready'&&access.state.context.kind==='guardian'&&
  access.state.context.profile.id===profileId&&access.state.context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===item.childId)));
 const blocked=new Set(results.filter(r=>r.outcome==='unknown').map(r=>key(r.item)));
 const eligible=visible.filter(item=>!blocked.has(key(item)));
 const chosen=eligible.filter(item=>selected.includes(key(item)));
 const toggle=(item:BatchItem)=>{if(locked.current||!eligible.some(x=>key(x)===key(item)))return;setSelected(values=>{const current=values.filter(v=>eligible.some(x=>key(x)===v));return current.includes(key(item))?current.filter(v=>v!==key(item)):current.length<batchLimit?[...current,key(item)]:current;});};
 const selectFirst=()=>{if(!locked.current)setSelected(eligible.slice(0,batchLimit).map(key));};
 const clear=()=>{if(!locked.current)setSelected([]);};
 async function reread(item:BatchItem,epoch:number):Promise<BatchResult>{
  if(!authorized(item,epoch))return {item,outcome:'unavailable-access'};
  try{
   const port=live.current.access.routineRead;
   if(!port)return {item,outcome:'unknown'};
   const result=await port.getChildWeek({familyId,childId:item.childId,weekStart});
   if(!authorized(item,epoch))return {item,outcome:'unavailable-access'};
   if(!result.ok)return {item,outcome:result.error==='forbidden'||result.error==='unauthorized'?'unavailable-access':'unknown',error:result.error};
   if(result.data.weekStart!==weekStart)return {item,outcome:'unknown'};
   const current=result.data.occurrences.find(o=>o.id===item.task.id);
   if(!current||current.attemptId!==item.task.attemptId)return {item,outcome:'changed'};
   if(current.status==='completed')return {item,outcome:'confirmed'};
   if(current.status==='awaiting_approval')return {item,outcome:'failed',error:'unavailable'};
   return {item,outcome:'changed'};
  }catch{return {item,outcome:'unknown'};}
 }
 const refresh=async(epoch:number)=>{await Promise.all([
  client.invalidateQueries({queryKey:['routine-week',epoch]}),client.invalidateQueries({queryKey:['routine-day',epoch]}),
  client.invalidateQueries({queryKey:['points-wallet',epoch]}),client.invalidateQueries({queryKey:['guided-task',epoch]}),
  client.invalidateQueries({queryKey:['task-groups-child',epoch]})
 ]);};
 async function execute(){
  if(locked.current||!chosen.length||!access.taskCompletion)return;
  const epoch=access.epoch,queue=chosen.slice(0,batchLimit);
  locked.current=true;setBusy(true);setProgress({processed:0,total:queue.length,mode:'approval'});setResults(rows=>rows.filter(r=>r.outcome==='unknown'));setSelected([]);
  try{
   for(const item of queue){
    if(!authorized(item,epoch))break;
    const current=live.current.items.find(x=>key(x)===key(item)&&x.childId===item.childId);
    let outcome:BatchResult;
    if(!current)outcome={item,outcome:'changed'};
    else{
     try{
      const port=live.current.access.taskCompletion;
      if(!port)break;
      const response=await port.approveTask({occurrenceId:item.task.id,attemptId:item.task.attemptId});
      if(!authorized(item,epoch))break;
      if(response.ok){
       outcome=response.data.id===item.task.id&&response.data.attemptId===item.task.attemptId&&response.data.status==='completed'?{item,outcome:'confirmed'}:await reread(item,epoch);
      }else if(response.error==='unauthorized'){setResults([]);setProgress(undefined);void live.current.access.refresh().catch(()=>{});break;}
      else if(response.error==='forbidden')outcome={item,outcome:'unavailable-access',error:response.error};
      else if(['unavailable','conflict','invalid_state'].includes(response.error))outcome=await reread(item,epoch);
      else outcome={item,outcome:'failed',error:response.error};
     }catch{outcome=await reread(item,epoch);}
    }
    if(!authorized(item,epoch))break;
    if(outcome.error==='unauthorized'){setResults([]);setProgress(undefined);void live.current.access.refresh().catch(()=>{});break;}
    setResults(rows=>[...rows,outcome]);setProgress(p=>p?{...p,processed:p.processed+1}:p);
   }
   await refresh(epoch).catch(()=>{});
  }finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 async function verifyUnknown(){
  if(locked.current)return;
  const epoch=access.epoch,queue=results.filter(r=>r.outcome==='unknown');
  if(!queue.length)return;
  locked.current=true;setBusy(true);setProgress({processed:0,total:queue.length,mode:'verify'});
  try{
   for(const previous of queue){
    if(!authorized(previous.item,epoch))break;
    const next=await reread(previous.item,epoch);
    if(!authorized(previous.item,epoch))break;
    if(next.error==='unauthorized'){setResults([]);setProgress(undefined);void live.current.access.refresh().catch(()=>{});break;}
    setResults(rows=>rows.map(r=>key(r.item)===key(previous.item)?next:r));setProgress(p=>p?{...p,processed:p.processed+1}:p);
   }
   await refresh(epoch).catch(()=>{});
  }finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 return {visible,chosen,busy,progress,results:results.filter(r=>access.active&&access.state.status==='ready'&&access.state.context.kind==='guardian'&&access.state.context.profile.id===profileId&&access.state.context.families.some(f=>f.id===familyId&&f.children.some(c=>c.id===r.item.childId))),blocked,toggle,selectFirst,clear,execute,verifyUnknown,key};
}
