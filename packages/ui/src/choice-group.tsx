import { AccessChoiceGrid } from './access-choice-grid';
import { RoutineStack } from './routine-stack';
import { RoutineText } from './routine-text';
import { SegmentOption } from './segment-option';

export type ChoiceGroupProps<T extends string> = {
 label:string; values:readonly T[]; selected:T|undefined; labels:Record<T,string>;
 onChange:(value:T)=>void; pending:boolean; compact?:boolean; appearance?:'outlined'|'segment';
};

/** Shared form selection. Preserve the approved outlined and segment appearances. */
export function ChoiceGroup<T extends string>({label,values,selected,labels,onChange,pending,appearance='outlined',compact=appearance==='segment'}:ChoiceGroupProps<T>){
 return <RoutineStack gap={8}><RoutineText bold>{label}</RoutineText><AccessChoiceGrid label={label} compact={compact}>{values.map(value=>
  appearance==='outlined'
   ?<SegmentOption key={value} appearance="outlined" selected={selected===value} disabled={pending} onPress={()=>onChange(value)}>{labels[value]}</SegmentOption>
   :<SegmentOption key={value} label={labels[value]} selected={selected===value} disabled={pending} onPress={()=>onChange(value)}/>)}</AccessChoiceGrid></RoutineStack>;
}
