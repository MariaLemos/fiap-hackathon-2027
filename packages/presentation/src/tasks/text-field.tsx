'use client';
import { useController,type Control,type FieldPath } from 'react-hook-form';
import { AccessField } from '@hackathon/ui';
import type { FormValues } from './task-editor-form';
export function TextField({control,name,label,pending,hint,placeholder}:{control:Control<FormValues>;name:FieldPath<FormValues>;label:string;pending:boolean;hint?:string;placeholder?:string}) {
 const {field,fieldState}=useController({control,name});
 const numeric=name==='durationMinutes'||name==='points'||name.endsWith('.durationMinutes');
 const required=['title','points','startsOn','scheduledTime'].includes(name)||name.endsWith('.instruction');
 return <AccessField label={label} testID={'task-'+name.replaceAll('.','-')} kind={numeric?'numeric':'text'} required={required} hint={hint} placeholder={placeholder} disabled={pending} field={{value:String(field.value??''),onChange:field.onChange,onBlur:field.onBlur,inputRef:field.ref,error:fieldState.error?.message}}/>;
}
