'use client';
import { useFamilyAccess } from '../family-access-provider';
import { MyDayRoutine } from '../routine-screens';
export function ChildScreen() {
 const {state}=useFamilyAccess();
 if(state.status!=='ready'||state.context.kind!=='child')return null;
 return <MyDayRoutine key={state.context.profile.id+':'+state.context.family.id} profileId={state.context.profile.id} familyId={state.context.family.id} displayName={state.context.profile.displayName}/>;
}
