-- B08 guided execution: snapshot reads, start and ordered steps only.
-- Timer remains presentation state; completion, points, choices, help are later slices.
create function private.guided_task_snapshot(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'title',o.title,'description',o.description,
   'category',o.category,'iconKey',o.icon_key,'status',o.status,'durationMinutes',o.duration_minutes,
   'steps',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'instruction',s.instruction,
     'position',s.position,'durationMinutes',s.duration_minutes,'done',s.done_at is not null) order by s.position)
     from public.task_occurrence_steps s where s.occurrence_id=o.id),'[]'::jsonb))
 from public.task_occurrences o where o.id=p_occurrence_id
$$;

-- Resolve only the current child's own occurrence. An unrelated or nonexistent
-- identifier yields the same denial, never revealing another child's information.
create function private.guided_task_family(p_occurrence_id uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select f.id from public.task_occurrences o join public.tasks t on t.id=o.task_id
 join public.profiles p on p.id=o.child_profile_id and p.child_family_id=t.family_id
 join public.families f on f.id=p.child_family_id
 where o.id=p_occurrence_id and private.identity_kind()='child' and p.id=private.active_profile()
   and p.kind='child' and p.archived_at is null and f.archived_at is null
$$;

-- Mutations linearize on family first, then occurrence, like B04/B06.
-- VOLATILE and a separate SELECT after the lock wait revalidate live device access.
create function private.lock_guided_task(p_occurrence_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare fam uuid; actor uuid;
begin
 fam:=private.guided_task_family(p_occurrence_id);
 if fam is null then return false; end if;
 perform 1 from public.families where id=fam and archived_at is null for no key update;
 if not found then return false; end if;
 if private.guided_task_family(p_occurrence_id) is distinct from fam then return false; end if;
 actor:=private.active_profile();
 perform 1 from public.task_occurrences where id=p_occurrence_id and child_profile_id=actor for update;
 if not found then return false; end if;
 return private.guided_task_family(p_occurrence_id) is not distinct from fam;
end $$;

create function public.get_my_task(p_occurrence_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if private.guided_task_family(p_occurrence_id) is null then return private.err('forbidden'); end if;
 return private.ok(private.guided_task_snapshot(p_occurrence_id));
end $$;

create function public.start_my_task(p_occurrence_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare occurrence public.task_occurrences%rowtype; ts timestamptz;
begin
 if not private.lock_guided_task(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into occurrence from public.task_occurrences where id=p_occurrence_id;
 if occurrence.status='in_progress' then return private.ok(private.guided_task_snapshot(p_occurrence_id)); end if;
 if occurrence.status<>'pending' or occurrence.started_at is not null or occurrence.started_by is not null
   or occurrence.submitted_at is not null or occurrence.submitted_by is not null
   or occurrence.confirmed_at is not null or occurrence.confirmed_by is not null
   or exists(select 1 from public.task_occurrence_steps where occurrence_id=p_occurrence_id and done_at is not null)
 then return private.err('invalid_state'); end if;
 ts:=clock_timestamp();
 update public.task_occurrences set status='in_progress',started_at=ts,started_by=private.active_profile(),updated_at=ts
 where id=p_occurrence_id;
 return private.ok(private.guided_task_snapshot(p_occurrence_id));
end $$;

create function public.complete_my_task_step(p_occurrence_id uuid,p_step_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare occurrence public.task_occurrences%rowtype; step public.task_occurrence_steps%rowtype; ts timestamptz;
begin
 if not private.lock_guided_task(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into step from public.task_occurrence_steps where id=p_step_id and occurrence_id=p_occurrence_id;
 if not found then return private.err('forbidden'); end if;
 select * into occurrence from public.task_occurrences where id=p_occurrence_id;
 if occurrence.status<>'in_progress' then return private.err('invalid_state'); end if;
 if step.done_at is not null then return private.ok(private.guided_task_snapshot(p_occurrence_id)); end if;
 if exists(select 1 from public.task_occurrence_steps s where s.occurrence_id=p_occurrence_id
   and s.position<step.position and s.done_at is null) then return private.err('invalid_state'); end if;
 ts:=clock_timestamp();
 update public.task_occurrence_steps set done_at=ts,done_by=private.active_profile() where id=p_step_id;
 update public.task_occurrences set updated_at=ts where id=p_occurrence_id;
 -- The last step does not submit or complete the occurrence and never awards points.
 return private.ok(private.guided_task_snapshot(p_occurrence_id));
end $$;

revoke execute on function private.guided_task_snapshot(uuid),private.guided_task_family(uuid),private.lock_guided_task(uuid)
 from public,anon,authenticated;
revoke execute on function public.get_my_task(uuid),public.start_my_task(uuid),public.complete_my_task_step(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.get_my_task(uuid),public.start_my_task(uuid),public.complete_my_task_step(uuid,uuid) to authenticated;
