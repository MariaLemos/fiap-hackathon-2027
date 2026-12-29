'use client';
import { useEffect,useRef,useState } from 'react';
import { AccessField,AccessNotice,RoutineAction,RoutineBox,RoutineClockFace,RoutineFlex,RoutineRow,RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { type TimerScope,type TimerStore,type TimerState,startTimer,pauseTimer,resumeTimer,remainingTimerMs,timerLabel,validTimerMinutes } from './execution-timer';

export function GuidedClock({scope,configuredMinutes,store,disabled=false}:{scope:TimerScope;configuredMinutes:number|null;store?:TimerStore;disabled?:boolean}){
 const [timer,setTimer]=useState<TimerState|null>(null),[now,setNow]=useState(Date.now),[minutes,setMinutes]=useState(String(configuredMinutes??10));
 const [loaded,setLoaded]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState<string>(),[revision,setRevision]=useState(0),[invalid,setInvalid]=useState(false);
 const mounted=useRef(false),busy=useRef(false);
 useEffect(()=>{
  mounted.current=true;let cancelled=false;setLoaded(false);setError(undefined);setTimer(null);
  if(!store){setError('O relógio local está indisponível neste aparelho.');return()=>{mounted.current=false;};}
  void store.read(scope).then(saved=>{if(!cancelled){setTimer(saved);setNow(Date.now());setMinutes(String(saved?saved.durationMs/60000:configuredMinutes??10));setLoaded(true);}},()=>{
   if(!cancelled)setError('Não foi possível recuperar o relógio. Tente novamente.');
  });
  return()=>{cancelled=true;mounted.current=false;};
 },[store,scope.profileId,scope.familyId,scope.occurrenceId,scope.stepId,configuredMinutes,revision]);
 const remaining=timer?remainingTimerMs(timer,now):Number(validTimerMinutes(minutes)?minutes:0)*60000;
 const finished=Boolean(timer&&remaining===0);
 useEffect(()=>{
  if(timer?.kind!=='running'||finished)return;
  const interval=setInterval(()=>setNow(Date.now()),250);
  return()=>clearInterval(interval);
 },[timer,finished]);
 async function persist(next:TimerState){
  if(!store||busy.current||disabled)return;
  busy.current=true;setSaving(true);setError(undefined);
  try{await store.save(next);if(mounted.current){setTimer(next);setNow(Date.now());}}
  catch{if(mounted.current)setError('Não foi possível guardar a alteração do relógio. Tente novamente.');}
  finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 const title=scope.stepId?'Relógio da etapa':'Relógio da atividade';
 const stateLabel=!timer?'Pronto para iniciar':finished?'Tempo encerrado':timer.kind==='paused'?'Pausado':'Tempo restante';
 return <RoutineBox testID="guided-clock">
  <RoutineRow wrap><RoutineFlex basis={130}><RoutineText size={16} bold heading>{title}</RoutineText></RoutineFlex><RoutineText size={12} color={brand.muted} bold>{stateLabel}</RoutineText></RoutineRow>
  {loaded?<>
   {!timer&&configuredMinutes===null&&<AccessField label="Duração do relógio (minutos)" kind="numeric" required testID="guided-timer-minutes" disabled={saving||disabled}
    field={{value:minutes,onChange:v=>{setMinutes(v);setInvalid(false);},error:invalid?'Escolha minutos inteiros positivos.':undefined}} hint="Escolha o tempo antes de iniciar."/>}
   <RoutineClockFace label={timerLabel(remaining)} remainingRatio={timer?remaining/timer.durationMs:validTimerMinutes(minutes)?1:0}/>
   {finished?<AccessNotice kind="info">O tempo acabou. Você pode continuar no seu ritmo.</AccessNotice>:
    !timer?<RoutineAction kind="soft" label="Iniciar relógio" testID="guided-timer-start" disabled={saving||disabled} onPress={()=>{if(!validTimerMinutes(minutes)){setInvalid(true);return;}void persist(startTimer(scope,Number(minutes),Date.now()));}}/>:
    timer.kind==='running'?<RoutineAction kind="soft" label="Pausar relógio" testID="guided-timer-pause" disabled={saving||disabled} onPress={()=>{void persist(pauseTimer(timer,Date.now()));}}/>:
    <RoutineAction kind="soft" label="Retomar relógio" testID="guided-timer-resume" disabled={saving||disabled} onPress={()=>{void persist(resumeTimer(timer,Date.now()));}}/>}
  </>:!error?<RoutineText color={brand.muted}>Recuperando o relógio…</RoutineText>:null}
  {error&&<RoutineStack gap={8}><AccessNotice kind="error">{error}</AccessNotice>{!loaded&&store&&<RoutineAction kind="soft" label="Tentar novamente o relógio" onPress={()=>setRevision(x=>x+1)}/>}</RoutineStack>}
 </RoutineBox>;
}
