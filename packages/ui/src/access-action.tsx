import type { PropsWithChildren } from 'react';
import { Button } from './button';
import { SegmentOption } from './segment-option';

/** Existing form contract; delegates all action styles and semantics. */
export function AccessAction({children,onPress,disabled=false,secondary=false,testID,selected,focusRef,expanded}:PropsWithChildren<{
 onPress:()=>void;disabled?:boolean;secondary?:boolean;testID?:string;selected?:boolean;focusRef?:(instance:unknown)=>void;expanded?:boolean;
}>){
 if(selected!==undefined)return <SegmentOption appearance="outlined" selected={selected} onPress={onPress}
  disabled={disabled} testID={testID} focusRef={focusRef} expanded={expanded}>{children}</SegmentOption>;
 return <Button variant={secondary?'secondary':'primary'} onPress={onPress} disabled={disabled} testID={testID}
  focusRef={focusRef} expanded={expanded}>{children}</Button>;
}
