/** Local presentation clock. No server status or points are derived from time. */
export type TimerScope={profileId:string;familyId:string;occurrenceId:string;stepId:string|null};
export type TimerState=TimerScope&{version:1;durationMs:number}&({kind:'running';deadlineMs:number}|{kind:'paused';remainingMs:number});
export interface TimerStorage{getItem(key:string):string|null|Promise<string|null>;setItem(key:string,value:string):void|Promise<void>;removeItem(key:string):void|Promise<void>}
export interface TimerStore{
 read(scope:TimerScope):Promise<TimerState|null>;
 save(value:TimerState):Promise<void>;
 clear():Promise<void>;
 retainOwner(scope:Pick<TimerScope,'profileId'|'familyId'>):Promise<void>;
 clearOccurrence(scope:Omit<TimerScope,'stepId'>):Promise<void>;
 clearStep(scope:TimerScope):Promise<void>;
 clearCompletedSteps(scope:Omit<TimerScope,'stepId'>,stepIds:readonly string[]):Promise<void>;
}
const maximum=2147483647*60000;
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v);
const id=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
export function validTimer(s:unknown):s is TimerState{
 return object(s)&&s.version===1&&id(s.profileId)&&id(s.familyId)&&id(s.occurrenceId)&&(s.stepId===null||id(s.stepId))&&integer(s.durationMs)&&s.durationMs>=60000&&s.durationMs<=maximum&&s.durationMs%60000===0&&
  (s.kind==='running'?integer(s.deadlineMs)&&s.deadlineMs>=0:s.kind==='paused'&&integer(s.remainingMs)&&s.remainingMs>=0&&s.remainingMs<=s.durationMs);
}
export function timerScopeMatches(a:TimerScope,b:TimerScope){return a.profileId===b.profileId&&a.familyId===b.familyId&&a.occurrenceId===b.occurrenceId&&a.stepId===b.stepId;}
export function validTimerMinutes(value:string){return /^\d+$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)>0&&Number(value)<=2147483647;}
export function startTimer(scope:TimerScope,minutes:number,now:number):TimerState{
 return {...scope,version:1,durationMs:minutes*60000,kind:'running',deadlineMs:now+minutes*60000};
}
export function remainingTimerMs(timer:TimerState,now:number){return Math.max(0,Math.min(timer.durationMs,timer.kind==='running'?timer.deadlineMs-now:timer.remainingMs));}
export function pauseTimer(timer:TimerState,now:number):TimerState{
 const {profileId,familyId,occurrenceId,stepId,version,durationMs}=timer;
 return {profileId,familyId,occurrenceId,stepId,version,durationMs,kind:'paused',remainingMs:remainingTimerMs(timer,now)};
}
export function resumeTimer(timer:TimerState,now:number):TimerState{
 const remaining=remainingTimerMs(timer,now);if(timer.kind==='running'||remaining===0)return timer;
 const {profileId,familyId,occurrenceId,stepId,version,durationMs}=timer;
 return {profileId,familyId,occurrenceId,stepId,version,durationMs,kind:'running',deadlineMs:now+remaining};
}
export function timerLabel(ms:number){const seconds=Math.ceil(ms/1000);return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
/** One small record per verified task/stage. The owner index uses small pages
 * so native SecureStore values stay below its practical small-value limits.
 * No remote state or credentials are persisted. Index before writing a record:
 * an interrupted write can leave a harmless indexed missing record, never an
 * unindexed record that another identity could accidentally restore. */
export function createTimerStore(storage:TimerStorage,key:string):TimerStore{
 const pageSize=16;
 type Owner={profileId:string;familyId:string;pages:number};
 let tail:Promise<void>=Promise.resolve();
 function serial<T>(operation:()=>Promise<T>):Promise<T>{
  const result=tail.then(operation);tail=result.then(()=>undefined,()=>undefined);return result;
 }
 const recordKey=(scope:TimerScope)=>scope.occurrenceId+'.'+(scope.stepId??'none');
 const validKey=(v:unknown):v is string=>typeof v==='string'&&v.split('.').length===2&&id(v.split('.')[0])&&(v.split('.')[1]==='none'||id(v.split('.')[1]));
 const sameOwner=(a:Owner,b:Omit<TimerScope,'stepId'|'occurrenceId'>)=>a.profileId===b.profileId&&a.familyId===b.familyId;
 async function owner():Promise<Owner|null>{
  const raw=await storage.getItem(key+'.owner');if(raw===null)return null;
  const v:unknown=JSON.parse(raw);
  if(!object(v)||!id(v.profileId)||!id(v.familyId)||!integer(v.pages)||v.pages<0||v.pages>2048)throw Error('Invalid timer index');
  return {profileId:v.profileId,familyId:v.familyId,pages:v.pages};
 }
 async function page(n:number):Promise<string[]>{
  const raw=await storage.getItem(key+'.i.'+n);
  if(raw===null)return [];
  const value:unknown=JSON.parse(raw);
  if(!Array.isArray(value)||value.length>pageSize||!value.every(validKey))throw Error('Invalid timer index page');
  return value;
 }
 async function clearAll(){
  const old=await owner();if(!old)return;
  for(let n=0;n<old.pages;n++){
   for(const k of await page(n))await storage.removeItem(key+'.t.'+k);
   await storage.removeItem(key+'.i.'+n);
  }
  await storage.removeItem(key+'.owner');
 }
 async function ownerFor(scope:TimerScope,create:boolean):Promise<Owner|null>{
  let current=await owner();
  if(current&&!sameOwner(current,scope)){await clearAll();current=null;}
  if(!current&&create){current={profileId:scope.profileId,familyId:scope.familyId,pages:0};await storage.setItem(key+'.owner',JSON.stringify(current));}
  return current;
 }
 async function remove(scope:Omit<TimerScope,'stepId'>,matches:(k:string)=>boolean){
  const current=await owner();if(!current||!sameOwner(current,scope))return;
  for(let n=0;n<current.pages;n++){
   const keys=await page(n),selected=keys.filter(matches);
   if(!selected.length)continue;
   for(const k of selected)await storage.removeItem(key+'.t.'+k);
   await storage.setItem(key+'.i.'+n,JSON.stringify(keys.filter(k=>!matches(k))));
  }
 }
 return {
  read:scope=>serial(async()=>{
   const current=await ownerFor(scope,false);if(!current)return null;
   const k=recordKey(scope);let listed=false;
   for(let n=0;n<current.pages;n++)if((await page(n)).includes(k)){listed=true;break;}
   if(!listed)return null;
   const raw=await storage.getItem(key+'.t.'+k);if(!raw)return null;
   try{const parsed:unknown=JSON.parse(raw);if(validTimer(parsed)&&timerScopeMatches(parsed,scope))return parsed;}catch{/* invalid record discarded */}
   await remove(scope,value=>value===k);return null;
  }),
  save:value=>serial(async()=>{
   if(!validTimer(value))throw Error('Invalid local timer');
   const current=await ownerFor(value,true);if(!current)throw Error('Timer owner unavailable');
   const k=recordKey(value);let firstFree=-1,freeKeys:string[]=[];
   for(let n=0;n<current.pages;n++){
    const keys=await page(n);
    if(keys.includes(k)){await storage.setItem(key+'.t.'+k,JSON.stringify(value));return;}
    if(firstFree<0&&keys.length<pageSize){firstFree=n;freeKeys=keys;}
   }
   if(firstFree<0){
    if(current.pages>=2048)throw Error('Timer storage capacity');
    firstFree=current.pages;
    // Owner advertises the new page before any record is written; a missing
    // page is equivalent to empty after interruption.
    await storage.setItem(key+'.owner',JSON.stringify({...current,pages:current.pages+1}));
   }
   await storage.setItem(key+'.i.'+firstFree,JSON.stringify([...freeKeys,k]));
   await storage.setItem(key+'.t.'+k,JSON.stringify(value));
  }),
  clear:()=>serial(clearAll),
  retainOwner:scope=>serial(async()=>{const current=await owner();if(current&&!sameOwner(current,scope))await clearAll();}),
  clearOccurrence:scope=>serial(()=>remove(scope,k=>k.startsWith(scope.occurrenceId+'.'))),
  clearStep:scope=>serial(()=>remove(scope,k=>k===recordKey(scope))),
  clearCompletedSteps:(scope,stepIds)=>serial(()=>{const keys=new Set(stepIds.filter(id).map(stepId=>scope.occurrenceId+'.'+stepId));return remove(scope,k=>keys.has(k));}),
 };
}
