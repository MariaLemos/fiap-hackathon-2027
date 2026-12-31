'use client';
import { AccessAction,AccessChoiceGrid,RoutineText,RoutineStack } from '@hackathon/ui';
export function Choice<T extends string>({label,values,selected,onChange,pending,labels,compact=false}:{label:string;values:readonly T[];selected:T|undefined;onChange:(v:T)=>void;pending:boolean;labels:Record<T,string>;compact?:boolean}) {
 return <RoutineStack gap={8}><RoutineText bold>{label}</RoutineText><AccessChoiceGrid label={label} compact={compact}>{values.map(value=><AccessAction key={value} selected={value===selected} secondary={value!==selected}
 disabled={pending} onPress={()=>onChange(value)}>{labels[value]}</AccessAction>)}</AccessChoiceGrid></RoutineStack>;
}
