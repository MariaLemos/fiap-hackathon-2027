import { routineTone,type RoutineColor } from './tokens';

/** Shared card surface recipe; callers retain their own responsive layout. */
export function cardFrameStyle({fill,outlined=true,padding,gap,radius}:{fill:RoutineColor;outlined?:boolean;padding:number;gap:number;radius:number}){
 return {backgroundColor:fill,borderRadius:radius,padding,gap,borderWidth:outlined?1:0,borderColor:routineTone.line};
}
