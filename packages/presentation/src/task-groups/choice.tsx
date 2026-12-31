import { AccessChoiceGrid,RoutineStack,RoutineText,SegmentOption } from '@hackathon/ui';
export function Choice<T extends string>({label,values,selected,labels,onChange,pending}:{label:string;values:readonly T[];selected:T;labels:Record<T,string>;onChange:(value:T)=>void;pending:boolean}){
 return <RoutineStack gap={8}><RoutineText bold>{label}</RoutineText><AccessChoiceGrid label={label}>{values.map(value=>
  <SegmentOption key={value} selected={selected===value} label={labels[value]} disabled={pending} onPress={()=>onChange(value)}/>)}</AccessChoiceGrid></RoutineStack>;
}
