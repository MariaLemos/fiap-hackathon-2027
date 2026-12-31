'use client';
import { useFamilyAccess } from '../family-access-provider';
import { WeeklyScope } from './weekly-scope';
export function WeeklyRoutineScreen(){
 const {state,epoch}=useFamilyAccess();
 if(state.status!=='ready'||state.context.kind!=='guardian')return null;
 const {families,profile}=state.context;
 return <WeeklyScope key={epoch+':'+profile.id} families={families} profileId={profile.id}/>;
}
