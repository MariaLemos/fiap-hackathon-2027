'use client';
import { useController,type Control,type FieldPath,type FieldValues } from 'react-hook-form';
import { FormField } from '@hackathon/ui';
export function Field<T extends FieldValues>({control,name,label,pending,hint,numeric=false,required=false,testPrefix='group',placeholder}:{control:Control<T>;name:FieldPath<T>;label:string;pending:boolean;hint?:string;numeric?:boolean;required?:boolean;testPrefix?:string;placeholder?:string}){
 const {field,fieldState}=useController({control,name});
 return <FormField label={label} testID={testPrefix+'-'+name.replaceAll('.','-')} placeholder={placeholder} disabled={pending} hint={hint} kind={numeric?'numeric':'text'} required={required} field={{value:String(field.value??''),onChange:field.onChange,onBlur:field.onBlur,inputRef:field.ref,error:fieldState.error?.message}}/>;
}
