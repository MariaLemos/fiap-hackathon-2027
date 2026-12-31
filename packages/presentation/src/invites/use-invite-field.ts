'use client';
import { useController,type Control,type FieldPath,type FieldValues } from 'react-hook-form';
import type { FieldControl } from '@hackathon/ui';
export function useInviteField<T extends FieldValues>(control:Control<T>,name:FieldPath<T>):FieldControl {
  const {field:f,fieldState}=useController({control,name});
  return {value:String(f.value??''),onChange:f.onChange,onBlur:f.onBlur,inputRef:f.ref,error:fieldState.error?.message};
}
