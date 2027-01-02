import { createSchoolEventUseCases, sameSchoolEventId, schoolEventAfter, schoolEventForViewer, validSchoolEvent, validSchoolEventList,
  SCHOOL_EVENT_PAGE_LIMIT, type SchoolEventPort, type SchoolEvent, type SchoolEventList, type SchoolEventType, type Result } from '@hackathon/core';

export type SchoolEventRpcArguments={
 list_school_events:{p_family_id:string;p_child_id:string|null;p_from:string;p_to:string;p_limit:number;p_after_date:string|null;p_after_id:string|null};
 save_school_event:{p_family_id:string;p_event_id:string;p_expected_version:string|null;p_title:string;p_event_type:SchoolEventType;
  p_description:string|null;p_date:string;p_time:string|null;p_participant_ids:string[]};
 cancel_school_event:{p_family_id:string;p_event_id:string;p_expected_version:string};
};
type CallSchoolEventRpc=<Name extends keyof SchoolEventRpcArguments,T>(name:Name,args:SchoolEventRpcArguments[Name],valid:(o:unknown)=>o is T)=>Promise<Result<T>>;
const authorMatches=(o:SchoolEvent,author:{id:string;kind:'child'|'guardian'})=>
 sameSchoolEventId(o.creatorId,author.id)&&o.creatorKind===author.kind;
const participantMatch=(a:readonly string[],b:readonly string[])=>a.length===b.length&&
 a.map(p=>p.toLowerCase()).sort().every((p,i)=>p===b[i]);
export function createSchoolEventRpcPort(call:CallSchoolEventRpc):SchoolEventPort{
 return createSchoolEventUseCases({
  listSchoolEvents:input=>call('list_school_events',{p_family_id:input.familyId,p_child_id:input.childId,p_from:input.from,p_to:input.to,
   p_limit:input.limit??SCHOOL_EVENT_PAGE_LIMIT,p_after_date:input.after?.date??null,p_after_id:input.after?.id??null},
   (o:unknown):o is SchoolEventList=>validSchoolEventList(o)&&sameSchoolEventId(o.familyId,input.familyId)&&
    (input.childId===null?o.childId===null:o.childId!==null&&sameSchoolEventId(o.childId,input.childId))&&
    o.from===input.from&&o.to===input.to&&o.events.length<=(input.limit??SCHOOL_EVENT_PAGE_LIMIT)&&
    o.events.every(e=>schoolEventForViewer(e,input.viewer)&&(!input.after||schoolEventAfter(e,input.after)))),
  saveSchoolEvent:input=>call('save_school_event',{p_family_id:input.familyId,p_event_id:input.eventId,p_expected_version:input.expectedVersion??null,
   p_title:input.title,p_event_type:input.eventType,p_description:input.description,p_date:input.date,p_time:input.time,p_participant_ids:input.participantIds},
   (o:unknown):o is SchoolEvent=>validSchoolEvent(o)&&sameSchoolEventId(o.id,input.eventId)&&sameSchoolEventId(o.familyId,input.familyId)&&
    o.cancelledAt===null&&authorMatches(o,input.originalAuthor??input.viewer)&&schoolEventForViewer(o,input.viewer)&&
    o.title===input.title&&o.eventType===input.eventType&&o.description===input.description&&o.date===input.date&&o.time===input.time&&
    participantMatch(o.participantIds,input.participantIds)&&BigInt(o.version)===(input.expectedVersion===undefined?1n:BigInt(input.expectedVersion)+1n)),
  cancelSchoolEvent:input=>call('cancel_school_event',{p_family_id:input.familyId,p_event_id:input.eventId,p_expected_version:input.expectedVersion},
   (o:unknown):o is SchoolEvent=>validSchoolEvent(o)&&sameSchoolEventId(o.id,input.eventId)&&sameSchoolEventId(o.familyId,input.familyId)&&
    authorMatches(o,input.originalAuthor)&&schoolEventForViewer(o,input.viewer)&&o.cancelledAt!==null&&BigInt(o.version)===BigInt(input.expectedVersion)+1n),
 });
}
