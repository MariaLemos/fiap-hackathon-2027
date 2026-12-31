'use client';
import { AccessAction,AccessChoiceGrid,BrandText,Surface } from '@hackathon/ui';
export function Choice<T extends string>({label,values,selected,onChange,pending,labels,compact=false}:{label:string;values:readonly T[];selected:T;onChange:(v:T)=>void;pending:boolean;labels:Record<T,string>;compact?:boolean}) {
 return <Surface><BrandText title level={2} size={18}>{label}</BrandText><AccessChoiceGrid label={label} compact={compact}>{values.map(value=><AccessAction key={value} selected={value===selected} secondary={value!==selected}
 disabled={pending} onPress={()=>onChange(value)}>{value===selected?'Selecionado: ':''}{labels[value]}</AccessAction>)}</AccessChoiceGrid></Surface>;
}
