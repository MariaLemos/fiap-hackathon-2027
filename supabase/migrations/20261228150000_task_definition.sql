-- B06 individual task definition, assignment, advance occurrence materialization.
-- Local implementation default only; 30-day horizon and scheduling remain proposals.
-- No execution, choice groups, approvals, ledger or points mutation in B06.
create table private.task_generation_policy (
  singleton boolean primary key default true check(singleton),
  horizon_days integer not null check(horizon_days between 1 and 90)
);
insert into private.task_generation_policy(horizon_days) values (30);
alter table private.task_generation_policy enable row level security;
revoke all on private.task_generation_policy from public,anon,authenticated;

-- Match ECMAScript String.trim whitespace at the server/DTO boundary.
create function private.task_trim(p_value text) returns text
language sql immutable strict set search_path='' as $$
 select btrim(p_value,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
revoke execute on function private.task_trim(text) from public,anon,authenticated;

create table public.tasks (
 id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id),
 title text not null check(length(private.task_trim(title)) between 1 and 120), description text check(description is null or length(description)<=1000),
 category text not null check(category in ('routine','school','wellbeing','home','other')),
 icon_key text not null check(icon_key in ('star','book','tooth','home','sports','sleep','meal')),
 duration_minutes integer check(duration_minutes>0), points integer not null check(points>=0),
 confirmation_mode text not null check(confirmation_mode in ('self','guardian')),
 recurrence text not null check(recurrence in ('once','daily','weekly')),
 starts_on date not null, ends_on date, weekdays smallint[],
 scheduled_time time, day_period text check(day_period in ('morning','afternoon','evening')),
 created_by uuid not null, creator_kind text generated always as ('guardian'::text) stored,
 foreign key(created_by,creator_kind) references public.profiles(id,kind),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), archived_at timestamptz,
 unique(id,family_id),
 check(ends_on is null or ends_on>=starts_on),
 check((scheduled_time is null)<>(day_period is null)),
 check((recurrence='once' and ends_on is null and weekdays is null) or
       (recurrence='daily' and weekdays is null) or
       (recurrence='weekly' and weekdays is not null and cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]))
);
create table public.task_assignments (
 id uuid primary key default gen_random_uuid(), task_id uuid not null references public.tasks(id),
 child_profile_id uuid not null, child_kind text generated always as ('child'::text) stored,
 foreign key(child_profile_id,child_kind) references public.profiles(id,kind),
 starts_on date not null, ends_on date, created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), archived_at timestamptz,
 check(ends_on is null or ends_on>=starts_on), unique(id,task_id,child_profile_id)
);
create unique index task_active_assignment on public.task_assignments(task_id,child_profile_id) where archived_at is null;
create table public.task_steps (
 id uuid primary key default gen_random_uuid(), task_id uuid not null references public.tasks(id),
 position integer not null check(position>=1), instruction text not null check(length(private.task_trim(instruction)) between 1 and 500),
 duration_minutes integer check(duration_minutes>0), archived_at timestamptz
);
create unique index task_active_step on public.task_steps(task_id,position) where archived_at is null;
create table public.task_occurrences (
 id uuid primary key default gen_random_uuid(), task_id uuid not null references public.tasks(id),
 child_profile_id uuid not null references public.profiles(id), assignment_id uuid not null,
 foreign key(assignment_id,task_id,child_profile_id) references public.task_assignments(id,task_id,child_profile_id),
 scheduled_date date not null, scheduled_time time, day_period text check(day_period in ('morning','afternoon','evening')),
 title text not null, description text, category text not null check(category in ('routine','school','wellbeing','home','other')), icon_key text not null check(icon_key in ('star','book','tooth','home','sports','sleep','meal')),
 duration_minutes integer check(duration_minutes>0), points integer not null check(points>=0),
 confirmation_mode text not null check(confirmation_mode in ('self','guardian')),
 status text not null default 'pending' check(status in ('pending','in_progress','awaiting_approval','completed','returned','cancelled')),
 cancellation_reason text check(cancellation_reason in ('schedule_edit','task_archived')),
 check(cancellation_reason is null or (status='cancelled' and started_at is null and submitted_at is null and confirmed_at is null and started_by is null and submitted_by is null and confirmed_by is null)),
 started_at timestamptz, submitted_at timestamptz, confirmed_at timestamptz,
 started_by uuid references public.profiles(id), submitted_by uuid references public.profiles(id), confirmed_by uuid references public.profiles(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(assignment_id,scheduled_date),
 -- Reassignment must not duplicate a previously executed opportunity.
 unique(task_id,child_profile_id,scheduled_date),
 check((scheduled_time is null)<>(day_period is null))
);
create table public.task_occurrence_steps (
 id uuid primary key default gen_random_uuid(), occurrence_id uuid not null references public.task_occurrences(id),
 source_task_step_id uuid references public.task_steps(id), position integer not null check(position>=1),
 instruction text not null, duration_minutes integer check(duration_minutes>0), done_at timestamptz,
 done_by uuid references public.profiles(id), unique(occurrence_id,position),
 check((done_at is null)=(done_by is null))
);
create index task_family_idx on public.tasks(family_id);
create index task_child_date_idx on public.task_occurrences(child_profile_id,scheduled_date);
create index task_assignment_child_idx on public.task_assignments(child_profile_id);
alter table public.tasks enable row level security;
alter table public.task_assignments enable row level security;
alter table public.task_steps enable row level security;
alter table public.task_occurrences enable row level security;
alter table public.task_occurrence_steps enable row level security;
revoke all on public.tasks,public.task_assignments,public.task_steps,public.task_occurrences,public.task_occurrence_steps from public,anon,authenticated;
grant select on public.tasks,public.task_assignments,public.task_steps,public.task_occurrences,public.task_occurrence_steps to authenticated;
create policy task_assignment_read on public.task_assignments for select to authenticated using(private.can_access_child(child_profile_id));
create policy task_read on public.tasks for select to authenticated using(private.is_active_guardian(family_id) or exists(
 select 1 from public.task_assignments a where a.task_id=tasks.id and a.child_profile_id=private.active_profile() and a.archived_at is null));
create policy task_step_read on public.task_steps for select to authenticated using(exists(select 1 from public.tasks t where t.id=task_steps.task_id));
create policy task_occurrence_read on public.task_occurrences for select to authenticated using(private.can_access_child(child_profile_id));
create policy task_occurrence_step_read on public.task_occurrence_steps for select to authenticated using(exists(select 1 from public.task_occurrences o where o.id=task_occurrence_steps.occurrence_id));

-- Reconciliation is a bounded server operation, serialized per task. Never
-- reconstruct past with current rules or touch started/returned/closed snapshots.
create function private.reconcile_task(p_task uuid,p_horizon integer,p_today date default null) returns integer
language plpgsql security definer set search_path='' as $$
declare task public.tasks%rowtype; today date; last_day date; count_rows integer;
begin
 if p_horizon not between 1 and 90 then raise exception 'invalid horizon'; end if;
 select * into task from public.tasks where id=p_task for update;
 if not found then return 0; end if;
 select coalesce(p_today,(clock_timestamp() at time zone timezone)::date) into today from public.families where id=task.family_id;
 last_day:=today+p_horizon-1;
 -- Execution slices must lock the same occurrence row before changing its status.
 perform 1 from public.task_occurrences where task_id=p_task and scheduled_date>=today and (status='pending' or (status='cancelled' and cancellation_reason='schedule_edit')) order by id for update;
 -- Cancel only pending and wholly unstarted opportunities, even if their date
 -- was in an earlier horizon. Record provenance; only a schedule-edit
 -- cancellation may be reinstated, never intentional/history cancellation.
 update public.task_occurrences o set status='cancelled',cancellation_reason=case when task.archived_at is null then 'schedule_edit' else 'task_archived' end,updated_at=clock_timestamp()
 where o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null
 and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and o.scheduled_date>=today
 and not exists(select 1 from public.task_occurrence_steps os where os.occurrence_id=o.id and os.done_at is not null)
 and (task.archived_at is not null or not exists (
   select 1 from public.task_assignments a join public.profiles p on p.id=a.child_profile_id and p.child_family_id=task.family_id and p.kind='child' and p.archived_at is null
   where a.task_id=p_task and a.child_profile_id=o.child_profile_id and a.archived_at is null
   and o.scheduled_date>=greatest(task.starts_on,a.starts_on)
   and (task.ends_on is null or o.scheduled_date<=task.ends_on)
   and (a.ends_on is null or o.scheduled_date<=a.ends_on)
   and (task.recurrence='daily' or (task.recurrence='once' and o.scheduled_date=task.starts_on)
      or (task.recurrence='weekly' and extract(isodow from o.scheduled_date)::smallint=any(task.weekdays)))));
 if task.archived_at is not null then return 0; end if;
 -- Restore the same opportunity ID, even if a child was removed and later
 -- reassigned under a new assignment row. No new opportunity or execution.
 update public.task_occurrences o set status='pending',cancellation_reason=null,assignment_id=a.id,updated_at=clock_timestamp()
 from public.task_assignments a join public.profiles p on p.id=a.child_profile_id and p.child_family_id=task.family_id and p.kind='child' and p.archived_at is null
 where o.task_id=p_task and a.task_id=p_task and a.child_profile_id=o.child_profile_id and a.archived_at is null
 and o.status='cancelled' and o.cancellation_reason='schedule_edit' and o.scheduled_date>=today
 and o.started_at is null and o.submitted_at is null and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null
 and not exists(select 1 from public.task_occurrence_steps os where os.occurrence_id=o.id and os.done_at is not null)
 and o.scheduled_date>=greatest(task.starts_on,a.starts_on)
 and (task.ends_on is null or o.scheduled_date<=task.ends_on) and (a.ends_on is null or o.scheduled_date<=a.ends_on)
 and (task.recurrence='daily' or (task.recurrence='once' and o.scheduled_date=task.starts_on)
      or (task.recurrence='weekly' and extract(isodow from o.scheduled_date)::smallint=any(task.weekdays)));
 -- Future eligible occurrences use the current definition; old rows are immutable.
 insert into public.task_occurrences(task_id,child_profile_id,assignment_id,scheduled_date,scheduled_time,day_period,
 title,description,category,icon_key,duration_minutes,points,confirmation_mode)
 select task.id,a.child_profile_id,a.id,d.day::date,task.scheduled_time,task.day_period,
 task.title,task.description,task.category,task.icon_key,task.duration_minutes,task.points,task.confirmation_mode
 from public.task_assignments a
 join public.profiles p on p.id=a.child_profile_id and p.kind='child' and p.child_family_id=task.family_id and p.archived_at is null
 cross join lateral generate_series(today::timestamp,last_day::timestamp,interval '1 day') d(day)
 where a.task_id=p_task and a.archived_at is null and d.day::date>=greatest(task.starts_on,a.starts_on)
 and (task.ends_on is null or d.day::date<=task.ends_on) and (a.ends_on is null or d.day::date<=a.ends_on)
 and (task.recurrence='daily' or (task.recurrence='once' and d.day::date=task.starts_on)
      or (task.recurrence='weekly' and extract(isodow from d.day)::smallint=any(task.weekdays)))
 on conflict(task_id,child_profile_id,scheduled_date) do nothing;
 get diagnostics count_rows=row_count;
 update public.task_occurrences o set scheduled_time=task.scheduled_time, day_period=task.day_period,
 title=task.title,description=task.description,category=task.category,icon_key=task.icon_key,
 duration_minutes=task.duration_minutes,points=task.points,confirmation_mode=task.confirmation_mode,
 updated_at=clock_timestamp()
 where o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null
 and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and o.scheduled_date>=today
 and not exists(select 1 from public.task_occurrence_steps os where os.occurrence_id=o.id and os.done_at is not null)
 and (o.scheduled_time,o.day_period,o.title,o.description,o.category,o.icon_key,o.duration_minutes,o.points,o.confirmation_mode)
 is distinct from (task.scheduled_time,task.day_period,task.title,task.description,task.category,task.icon_key,task.duration_minutes,task.points,task.confirmation_mode);
 -- Replace only changed eligible step snapshots. Identical reruns preserve IDs.
 delete from public.task_occurrence_steps os using public.task_occurrences o
 where os.occurrence_id=o.id and o.task_id=p_task and o.status='pending' and o.started_at is null
 and o.submitted_at is null and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and o.scheduled_date>=today
 and not exists(select 1 from public.task_occurrence_steps done where done.occurrence_id=o.id and done.done_at is not null)
 and not exists(select 1 from public.task_steps s where s.task_id=p_task and s.archived_at is null
   and s.id=os.source_task_step_id and s.position=os.position and s.instruction=os.instruction and s.duration_minutes is not distinct from os.duration_minutes);
 insert into public.task_occurrence_steps(occurrence_id,source_task_step_id,position,instruction,duration_minutes)
 select o.id,s.id,s.position,s.instruction,s.duration_minutes from public.task_occurrences o
 join public.task_steps s on s.task_id=o.task_id and s.archived_at is null
 where o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null and o.confirmed_at is null
 and o.started_by is null and o.submitted_by is null and o.confirmed_by is null
 and o.scheduled_date>=today and not exists(select 1 from public.task_occurrence_steps done where done.occurrence_id=o.id and done.done_at is not null)
 on conflict(occurrence_id,position) do nothing;
 return count_rows;
end $$;
revoke execute on function private.reconcile_task(uuid,integer,date) from public,anon,authenticated;

create function private.task_summary(p_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('id',t.id,'familyId',t.family_id,'title',t.title,'description',t.description,
 'category',t.category,'iconKey',t.icon_key,'durationMinutes',t.duration_minutes,'points',t.points,
 'confirmationMode',t.confirmation_mode,'recurrence',t.recurrence,'startsOn',t.starts_on,'endsOn',t.ends_on,
 'weekdays',t.weekdays,'scheduledTime',case when t.scheduled_time is null then null else substring(t.scheduled_time::text from 1 for 5) end,'dayPeriod',t.day_period,
 'childIds',coalesce((select jsonb_agg(a.child_profile_id order by a.child_profile_id) from public.task_assignments a where a.task_id=t.id and a.archived_at is null),'[]'::jsonb),
 'steps',coalesce((select jsonb_agg(jsonb_build_object('instruction',s.instruction,'durationMinutes',s.duration_minutes) order by s.position) from public.task_steps s where s.task_id=t.id and s.archived_at is null),'[]'::jsonb))
 from public.tasks t where t.id=p_id
$$;
revoke execute on function private.task_summary(uuid) from public,anon,authenticated;
create function public.list_task_definitions(p_family_id uuid,p_child_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
 if p_child_id is not null and not exists(select 1 from public.profiles where id=p_child_id and kind='child' and child_family_id=p_family_id and archived_at is null) then return private.err('forbidden'); end if;
 return private.ok(coalesce((select jsonb_agg(private.task_summary(t.id) order by t.created_at,t.id) from public.tasks t
 where t.family_id=p_family_id and t.archived_at is null and (p_child_id is null or exists(select 1 from public.task_assignments a where a.task_id=t.id and a.child_profile_id=p_child_id and a.archived_at is null))),'[]'::jsonb));
end $$;
create function public.save_task_definition(p_family_id uuid,p_task_id uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; target uuid; children uuid[]; v_weekdays smallint[]; normalized_steps jsonb; step jsonb; position integer:=0; horizon integer; start_date date; end_date date;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile();
 if p_input is null or jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'childIds') is distinct from 'array' or jsonb_typeof(p_input->'steps') is distinct from 'array'
 then return private.err('validation_error'); end if;
 if jsonb_array_length(p_input->'childIds') not between 1 and 100 or jsonb_array_length(p_input->'steps')>50
 or jsonb_typeof(p_input->'title') is distinct from 'string' or jsonb_typeof(p_input->'points') is distinct from 'number'
 or (p_input->>'durationMinutes' is not null and jsonb_typeof(p_input->'durationMinutes') is distinct from 'number')
 or exists(select 1 from jsonb_array_elements(p_input->'steps') s(value) where jsonb_typeof(s.value) is distinct from 'object'
   or jsonb_typeof(s.value->'instruction') is distinct from 'string' or (s.value->>'durationMinutes' is not null and jsonb_typeof(s.value->'durationMinutes') is distinct from 'number'))
 then return private.err('validation_error'); end if;
 select array_agg(distinct value::uuid) into children from jsonb_array_elements_text(p_input->'childIds');
 if cardinality(children)<>jsonb_array_length(p_input->'childIds') or exists(select 1 from unnest(children) c(id)
 where not exists(select 1 from public.profiles p where p.id=c.id and p.kind='child' and p.child_family_id=p_family_id and p.archived_at is null)) then return private.err('forbidden'); end if;
 if p_input->>'recurrence'='weekly' then
   if jsonb_typeof(p_input->'weekdays') is distinct from 'array' then return private.err('validation_error'); end if;
   select array_agg(distinct value::smallint order by value::smallint) into v_weekdays from jsonb_array_elements_text(p_input->'weekdays');
   if v_weekdays is null or cardinality(v_weekdays)<>jsonb_array_length(p_input->'weekdays') then return private.err('validation_error'); end if;
 elsif p_input->>'weekdays' is not null then return private.err('validation_error'); end if;
 if (p_input->>'scheduledTime' is not null and (jsonb_typeof(p_input->'scheduledTime') is distinct from 'string'
    or p_input->>'scheduledTime' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 or p_input->>'startsOn' is null or p_input->>'startsOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 or (p_input->>'endsOn' is not null and p_input->>'endsOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
 then return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(jsonb_build_object('instruction',private.task_trim(value->>'instruction'),
   'durationMinutes',(value->>'durationMinutes')::integer) order by ord),'[]'::jsonb) into normalized_steps
 from jsonb_array_elements(p_input->'steps') with ordinality as input(value,ord);
 start_date:=(p_input->>'startsOn')::date; end_date:=(p_input->>'endsOn')::date;
 if start_date is null then return private.err('validation_error'); end if;
 if p_task_id is null then
 insert into public.tasks(family_id,title,description,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,starts_on,ends_on,weekdays,scheduled_time,day_period,created_by)
 values(p_family_id,private.task_trim(p_input->>'title'),nullif(private.task_trim(p_input->>'description'),''),p_input->>'category',p_input->>'iconKey',
 (p_input->>'durationMinutes')::integer,(p_input->>'points')::integer,p_input->>'confirmationMode',p_input->>'recurrence',start_date,end_date,v_weekdays,
 (p_input->>'scheduledTime')::time,p_input->>'dayPeriod',actor) returning id into target;
 else
 select id into target from public.tasks where id=p_task_id and family_id=p_family_id and archived_at is null for update;
 if target is null then return private.err('forbidden'); end if;
 update public.tasks set title=private.task_trim(p_input->>'title'),description=nullif(private.task_trim(p_input->>'description'),''),category=p_input->>'category',
 icon_key=p_input->>'iconKey',duration_minutes=(p_input->>'durationMinutes')::integer,points=(p_input->>'points')::integer,
 confirmation_mode=p_input->>'confirmationMode',recurrence=p_input->>'recurrence',starts_on=start_date,ends_on=end_date,
 weekdays=v_weekdays,scheduled_time=(p_input->>'scheduledTime')::time,day_period=p_input->>'dayPeriod',updated_at=clock_timestamp()
 where id=target;
 end if;
 update public.task_assignments set archived_at=clock_timestamp() where task_id=target and archived_at is null and not(child_profile_id=any(children));
 update public.task_assignments set starts_on=start_date,ends_on=end_date where task_id=target and archived_at is null;
 insert into public.task_assignments(task_id,child_profile_id,starts_on,ends_on,created_by)
 select target,c.id,start_date,end_date,actor from unnest(children) c(id)
 where not exists(select 1 from public.task_assignments a where a.task_id=target and a.child_profile_id=c.id and a.archived_at is null);
 -- Keep unchanged step rows (and historical references) when the ordered definition stays the same.
 if coalesce((select jsonb_agg(jsonb_build_object('instruction',s.instruction,'durationMinutes',s.duration_minutes) order by s.position)
 from public.task_steps s where s.task_id=target and s.archived_at is null),'[]'::jsonb) is distinct from normalized_steps then
 update public.task_steps set archived_at=clock_timestamp() where task_id=target and archived_at is null;
 for step in select value from jsonb_array_elements(normalized_steps) loop
 position:=position+1;
 insert into public.task_steps(task_id,position,instruction,duration_minutes)
 values(target,position,private.task_trim(step->>'instruction'),(step->>'durationMinutes')::integer);
 end loop;
 end if;
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task(target,horizon);
 return private.ok(private.task_summary(target));
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format or check_violation or not_null_violation or array_subscript_error then
 return private.err('validation_error');
end $$;
create function public.archive_task_definition(p_family_id uuid,p_task_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 select id into target from public.tasks where id=p_task_id and family_id=p_family_id for update;
 if target is null then return private.err('forbidden'); end if;
 update public.tasks set archived_at=coalesce(archived_at,clock_timestamp()) where id=target;
 update public.task_assignments set archived_at=coalesce(archived_at,clock_timestamp()) where task_id=target;
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task(target,horizon);
 return private.ok(null);
end $$;
-- Authorized family refresh supports local recovery of current/future gaps. No
-- scheduler/cron or unsupported historical reconstruction is provisioned.
create function public.refresh_task_occurrences(p_family_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer; generated integer:=0; family_today date;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 select horizon_days into horizon from private.task_generation_policy;
 select (clock_timestamp() at time zone timezone)::date into family_today from public.families where id=p_family_id;
 for target in select id from public.tasks where family_id=p_family_id and archived_at is null order by id loop
 generated:=generated+private.reconcile_task(target,horizon,family_today);
 end loop;
 return private.ok(to_jsonb(generated));
end $$;
revoke execute on function public.list_task_definitions(uuid,uuid),public.save_task_definition(uuid,uuid,jsonb),
 public.archive_task_definition(uuid,uuid),public.refresh_task_occurrences(uuid) from public,anon,authenticated;
grant execute on function public.list_task_definitions(uuid,uuid),public.save_task_definition(uuid,uuid,jsonb),
 public.archive_task_definition(uuid,uuid),public.refresh_task_occurrences(uuid) to authenticated;
