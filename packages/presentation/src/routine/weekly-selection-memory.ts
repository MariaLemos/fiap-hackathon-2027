import { isMonday,type FamilyAccessPort,type FamilySummary } from '@hackathon/core';

export type WeeklySelection = {familyId?:string;childId?:string;weekStart?:string};
/** Ephemeral only; belongs to one verified guardian, provider and epoch. */
export type WeeklySelectionMemory = {ownerPort:FamilyAccessPort;epoch:number;profileId:string;selection:WeeklySelection & {familyId:string}};

export function restoreWeeklySelection(memory:WeeklySelectionMemory|undefined,ownerPort:FamilyAccessPort|null,epoch:number,profileId:string,families:readonly FamilySummary[]):WeeklySelection {
 if(!memory||memory.ownerPort!==ownerPort||memory.epoch!==epoch||memory.profileId!==profileId)return {};
 const {familyId,childId,weekStart}=memory.selection;
 const family=families.find(f=>f.id===familyId);
 if(!family||childId&&!family.children.some(child=>child.id===childId)||weekStart!==undefined&&!isMonday(weekStart))return {};
 return {familyId,childId,weekStart};
}
