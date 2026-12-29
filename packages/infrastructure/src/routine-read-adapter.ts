import { validChildDay,validChildWeek,type RoutineReadPort,type Result } from '@hackathon/core';
export type RoutineRpcArguments={
 get_my_day:Record<string,never>;
 get_child_week:{p_family_id:string;p_child_id:string;p_week_start:string|null};
};
type CallRoutineRpc=<Name extends keyof RoutineRpcArguments,T>(name:Name,args:RoutineRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
export function createRoutineRpcPort(call:CallRoutineRpc):RoutineReadPort{
 return {getMyDay:()=>call('get_my_day',{},validChildDay),getChildWeek:input=>call('get_child_week',{p_family_id:input.familyId,p_child_id:input.childId,p_week_start:input.weekStart??null},validChildWeek)};
}
