-- B10 occurrence confirmation provenance, independent of wallet movement.
-- Existing scoped public reads remain authoritative; no client can call this
-- projection or choose an actor. Historical actor identity stays in the row.
create function private.confirmation_summary(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('actorName',btrim(actor.display_name),'actorKind',actor.kind,
   'confirmedAt',o.confirmed_at,'timezone',f.timezone)
 from public.task_occurrences o
 join public.profiles actor on actor.id=o.confirmed_by
 join public.profiles child on child.id=o.child_profile_id and child.kind='child'
 join public.families f on f.id=child.child_family_id
 where o.id=p_occurrence_id and o.status='completed' and o.confirmed_at is not null
   and (actor.id=child.id or (actor.kind='guardian' and exists (
      select 1 from public.family_memberships membership
      where membership.family_id=f.id and membership.guardian_profile_id=actor.id)))
$$;
-- Historical attribution remains visible after the confirming guardian's
-- membership is revoked, but current callers must still pass scoped RPCs.
revoke execute on function private.confirmation_summary(uuid) from public,anon,authenticated;

create or replace function private.calendar_occurrences(p_child_id uuid,p_start date,p_end date) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'scheduledDate',o.scheduled_date,'scheduledTime',case when o.scheduled_time is null then null else substring(o.scheduled_time::text from 1 for 5) end,
    'dayPeriod',o.day_period,'title',o.title,'category',o.category,'iconKey',o.icon_key,'status',o.status)||jsonb_strip_nulls(jsonb_build_object('confirmation',private.confirmation_summary(o.id)))
    order by o.scheduled_date,o.scheduled_time nulls last,
      case o.day_period when 'morning' then 0 when 'afternoon' then 1 when 'evening' then 2 else 3 end,coalesce(o.group_occurrence_id,o.id),o.position nulls last,o.id),'[]'::jsonb)
    from public.task_occurrences o
    where o.child_profile_id=p_child_id and o.scheduled_date between p_start and p_end
$$;

create or replace function private.guided_task_snapshot(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'title',o.title,'description',o.description,
   'category',o.category,'iconKey',o.icon_key,'status',o.status,'durationMinutes',o.duration_minutes,
   'steps',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'instruction',s.instruction,
     'position',s.position,'durationMinutes',s.duration_minutes,'done',s.done_at is not null) order by s.position)
     from public.task_occurrence_steps s where s.occurrence_id=o.id),'[]'::jsonb))
   ||jsonb_strip_nulls(jsonb_build_object('confirmation',private.confirmation_summary(o.id)))
 from public.task_occurrences o where o.id=p_occurrence_id
$$;
