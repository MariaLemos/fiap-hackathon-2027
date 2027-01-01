import { ChoiceGroup,type ChoiceGroupProps } from '@hackathon/ui';

/** Group editors retain their established segment appearance. */
export function Choice<T extends string>(props:Omit<ChoiceGroupProps<T>,'appearance'|'compact'> & {selected:T}){
 return <ChoiceGroup {...props} appearance="segment"/>;
}
