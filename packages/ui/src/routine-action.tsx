import { Button } from './button';
import { SegmentOption } from './segment-option';

/** Compatibility during migration. New actions use Button variants directly. */
export function RoutineAction({label,display=label,icon,onPress,disabled=false,kind='outline',selected,testID,flex=false}:{
 label:string;display?:string;icon?:string;onPress:()=>void;disabled?:boolean;kind?:'outline'|'soft'|'plain'|'segment'|'primary'|'banner-icon';selected?:boolean;testID?:string;flex?:boolean;
}){
 const props={label,onPress,disabled,testID,flex};
 if(kind==='segment'||selected!==undefined)return <SegmentOption {...props} selected={selected??false}
  appearance={kind==='segment'?'segment':'outlined'} icon={icon} display={display}/>;
 if(display===''&&icon)return <Button {...props} variant="icon" icon={icon} onDark={kind==='banner-icon'} compact/>;
 return <Button {...props} icon={icon} compact variant={kind==='primary'?'primary':kind==='plain'?'link':'secondary'}>{display}</Button>;
}
