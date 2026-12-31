-- B09 candidate schema: independent individual/group origins; no execution or points.
-- Internal group records are exposed only by scoped RPCs; group snapshots are immutable once started.
create table public.task_groups (
 id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id),
 title text not null check(length(private.task_trim(title)) between 1 and 120),
 mode text not null check(mode in ('reorder','choose_one')),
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
       (recurrence='weekly' and weekdays is not null and cardinality(weekdays) between 1 and 7
        and array_position(weekdays,null) is null and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]))
);
-- Composite foreign keys enforce same-family definitions, children and origins
-- independently of the RPC. The nullable guardian child_family_id is harmless.
alter table public.profiles add constraint profiles_child_family_unique unique(id,child_family_id);
create table public.task_group_items (
 id uuid primary key default gen_random_uuid(), group_id uuid not null, family_id uuid not null,
 task_id uuid not null, position integer not null check(position>=1), archived_at timestamptz,
 foreign key(group_id,family_id) references public.task_groups(id,family_id),
 foreign key(task_id,family_id) references public.tasks(id,family_id),
 unique(id,group_id),unique(id,group_id,task_id)
);
create unique index task_group_active_item on public.task_group_items(group_id,task_id) where archived_at is null;
create unique index task_group_active_position on public.task_group_items(group_id,position) where archived_at is null;
create table public.task_group_assignments (
 id uuid primary key default gen_random_uuid(), group_id uuid not null, family_id uuid not null, child_profile_id uuid not null,
 starts_on date not null, ends_on date, created_by uuid not null,
 creator_kind text generated always as ('guardian'::text) stored,
 foreign key(created_by,creator_kind) references public.profiles(id,kind),
 foreign key(group_id,family_id) references public.task_groups(id,family_id),
 foreign key(child_profile_id,family_id) references public.profiles(id,child_family_id),
 created_at timestamptz not null default now(), archived_at timestamptz,
 check(ends_on is null or ends_on>=starts_on), unique(id,group_id,child_profile_id,family_id)
);
create unique index task_group_active_assignment on public.task_group_assignments(group_id,child_profile_id) where archived_at is null;
create table public.task_group_occurrences (
 id uuid primary key default gen_random_uuid(), group_assignment_id uuid not null, group_id uuid not null,
 family_id uuid not null, child_profile_id uuid not null, scheduled_date date not null,
 foreign key(group_assignment_id,group_id,child_profile_id,family_id)
   references public.task_group_assignments(id,group_id,child_profile_id,family_id),
 scheduled_time time, day_period text check(day_period in ('morning','afternoon','evening')),
 title text not null, mode text not null check(mode in ('reorder','choose_one')),
 items_snapshot jsonb not null check(jsonb_typeof(items_snapshot)='array'),
 selected_item_id uuid, selected_at timestamptz, selected_by uuid references public.profiles(id),
 foreign key(selected_item_id,group_id) references public.task_group_items(id,group_id),
 cancelled_at timestamptz, cancellation_reason text check(cancellation_reason in ('group_schedule_edit','group_archived')),
 check((cancelled_at is null)=(cancellation_reason is null)), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(group_assignment_id,scheduled_date), unique(group_id,child_profile_id,scheduled_date),
 unique(id,group_id,child_profile_id,scheduled_date),
 check((scheduled_time is null)<>(day_period is null)),
 check((selected_item_id is null and selected_at is null and selected_by is null) or
       (mode='choose_one' and selected_item_id is not null and selected_at is not null and selected_by is not null and selected_by=child_profile_id))
);
create index task_group_occurrences_child_date on public.task_group_occurrences(child_profile_id,scheduled_date);
alter table public.task_groups enable row level security;
alter table public.task_group_items enable row level security;
alter table public.task_group_assignments enable row level security;
alter table public.task_group_occurrences enable row level security;
revoke all on public.task_groups,public.task_group_items,public.task_group_assignments,public.task_group_occurrences from public,anon,authenticated;

-- The old individual uniqueness rule must continue protecting reassignments,
-- but must no longer conflate independent group and individual origins.
alter table public.task_occurrences alter column assignment_id drop not null;
alter table public.task_occurrences add column group_occurrence_id uuid,
 add column group_item_id uuid, add column group_id uuid, add column position integer,
 add constraint task_occurrence_group_session_fk foreign key(group_occurrence_id,group_id,child_profile_id,scheduled_date)
 references public.task_group_occurrences(id,group_id,child_profile_id,scheduled_date),
 add constraint task_occurrence_group_item_fk foreign key(group_item_id,group_id,task_id)
 references public.task_group_items(id,group_id,task_id),
 add constraint task_occurrence_origin check(
  (assignment_id is not null and group_occurrence_id is null and group_item_id is null and group_id is null and position is null) or
  (assignment_id is null and group_occurrence_id is not null and group_item_id is not null and group_id is not null and position is not null and position>=1)),
 add constraint task_occurrence_group_item_unique unique(group_occurrence_id,group_item_id);
create unique index task_occurrence_group_active_position on public.task_occurrences(group_occurrence_id,position) where group_occurrence_id is not null and status<>'cancelled';
-- Group-wide reconciliation counts all historical statuses and locks the date range
-- under the existing family lock. Session/item indexes do not lead with group_id.
create index task_occurrence_group_date_idx on public.task_occurrences(group_id,scheduled_date) where group_id is not null;
alter table public.task_occurrences drop constraint task_occurrences_task_id_child_profile_id_scheduled_date_key;
create unique index task_occurrence_individual_child_date
 on public.task_occurrences(task_id,child_profile_id,scheduled_date) where assignment_id is not null;
-- Choice cancellation is distinguishable from intentional/archived/schedule cancellation.
alter table public.task_occurrences drop constraint task_occurrences_cancellation_reason_check;
alter table public.task_occurrences add constraint task_occurrences_cancellation_reason_check
 check(cancellation_reason in ('schedule_edit','task_archived','choice_changed','group_archived','group_schedule_edit'));

-- Restrict existing individual reconciliation to the same origin as before B09.
create or replace function private.reconcile_task(p_task uuid,p_horizon integer,p_today date default null) returns integer
language plpgsql security definer set search_path='' as $$
declare task public.tasks%rowtype; today date; last_day date; count_rows integer;
begin
 if p_horizon not between 1 and 90 then raise exception 'invalid horizon'; end if;
 select * into task from public.tasks where id=p_task for update;
 if not found then return 0; end if;
 select coalesce(p_today,(clock_timestamp() at time zone timezone)::date) into today from public.families where id=task.family_id;
 last_day:=today+p_horizon-1;
 -- Execution slices must lock the same occurrence row before changing its status.
 perform 1 from public.task_occurrences where assignment_id is not null and task_id=p_task and scheduled_date>=today and (status='pending' or (status='cancelled' and cancellation_reason='schedule_edit')) order by id for update;
 -- Cancel only pending and wholly unstarted opportunities, even if their date
 -- was in an earlier horizon. Record provenance; only a schedule-edit
 -- cancellation may be reinstated, never intentional/history cancellation.
 update public.task_occurrences o set status='cancelled',cancellation_reason=case when task.archived_at is null then 'schedule_edit' else 'task_archived' end,updated_at=clock_timestamp()
 where o.assignment_id is not null and o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null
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
 where o.assignment_id is not null and o.task_id=p_task and a.task_id=p_task and a.child_profile_id=o.child_profile_id and a.archived_at is null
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
 on conflict(task_id,child_profile_id,scheduled_date) where assignment_id is not null do nothing;
 get diagnostics count_rows=row_count;
 update public.task_occurrences o set scheduled_time=task.scheduled_time, day_period=task.day_period,
 title=task.title,description=task.description,category=task.category,icon_key=task.icon_key,
 duration_minutes=task.duration_minutes,points=task.points,confirmation_mode=task.confirmation_mode,
 updated_at=clock_timestamp()
 where o.assignment_id is not null and o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null
 and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and o.scheduled_date>=today
 and not exists(select 1 from public.task_occurrence_steps os where os.occurrence_id=o.id and os.done_at is not null)
 and (o.scheduled_time,o.day_period,o.title,o.description,o.category,o.icon_key,o.duration_minutes,o.points,o.confirmation_mode)
 is distinct from (task.scheduled_time,task.day_period,task.title,task.description,task.category,task.icon_key,task.duration_minutes,task.points,task.confirmation_mode);
 -- Replace only changed eligible step snapshots. Identical reruns preserve IDs.
 delete from public.task_occurrence_steps os using public.task_occurrences o
 where os.occurrence_id=o.id and o.assignment_id is not null and o.task_id=p_task and o.status='pending' and o.started_at is null
 and o.submitted_at is null and o.confirmed_at is null and o.started_by is null and o.submitted_by is null and o.confirmed_by is null and o.scheduled_date>=today
 and not exists(select 1 from public.task_occurrence_steps done where done.occurrence_id=o.id and done.done_at is not null)
 and not exists(select 1 from public.task_steps s where s.task_id=p_task and s.archived_at is null
   and s.id=os.source_task_step_id and s.position=os.position and s.instruction=os.instruction and s.duration_minutes is not distinct from os.duration_minutes);
 insert into public.task_occurrence_steps(occurrence_id,source_task_step_id,position,instruction,duration_minutes)
 select o.id,s.id,s.position,s.instruction,s.duration_minutes from public.task_occurrences o
 join public.task_steps s on s.task_id=o.task_id and s.archived_at is null
 where o.assignment_id is not null and o.task_id=p_task and o.status='pending' and o.started_at is null and o.submitted_at is null and o.confirmed_at is null
 and o.started_by is null and o.submitted_by is null and o.confirmed_by is null
 and o.scheduled_date>=today and not exists(select 1 from public.task_occurrence_steps done where done.occurrence_id=o.id and done.done_at is not null)
 on conflict(occurrence_id,position) do nothing;
 return count_rows;
end $$;


-- Snapshot and child mutations. Group definition/assignment materialization
-- and overlap policy are separate; all mutations use family-first locks.
create function private.group_item_snapshot(p_group_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'taskId',t.id,'position',i.position,
   'title',t.title,'description',t.description,'category',t.category,'iconKey',t.icon_key,
   'durationMinutes',t.duration_minutes,'points',t.points,'confirmationMode',t.confirmation_mode,
   'steps',coalesce((select jsonb_agg(jsonb_build_object('sourceTaskStepId',s.id,'position',s.position,
     'instruction',s.instruction,'durationMinutes',s.duration_minutes) order by s.position) from public.task_steps s
     where s.task_id=t.id and s.archived_at is null),'[]'::jsonb)) order by i.position),'[]'::jsonb)
 from public.task_group_items i join public.tasks t on t.id=i.task_id
 where i.group_id=p_group_id and i.archived_at is null and t.archived_at is null
$$;
create function private.group_has_execution(p_group_occurrence_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.task_occurrences o
 where o.group_occurrence_id=p_group_occurrence_id and (
 o.status not in ('pending','cancelled') or o.started_at is not null or o.started_by is not null or
 o.submitted_at is not null or o.submitted_by is not null or o.confirmed_at is not null or o.confirmed_by is not null or
 exists(select 1 from public.task_occurrence_steps s where s.occurrence_id=o.id and s.done_at is not null)))
$$;
create function private.group_choice_summary(p_group_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',g.id,'title',g.title,'mode',g.mode,'scheduledDate',g.scheduled_date,
  'scheduledTime',case when g.scheduled_time is null then null else substring(g.scheduled_time::text from 1 for 5) end,
  'dayPeriod',g.day_period,'selectedItemId',g.selected_item_id,
  'items',coalesce((select jsonb_agg(jsonb_build_object('id',item->'id','taskId',item->'taskId','title',item->'title',
    'category',item->'category','iconKey',item->'iconKey','durationMinutes',item->'durationMinutes',
    'position',case when g.mode='choose_one' then (item->>'position')::integer else coalesce(o.position,(item->>'position')::integer) end,'occurrenceId',o.id,'status',o.status)
    order by case when g.mode='choose_one' then (item->>'position')::integer else coalesce(o.position,(item->>'position')::integer) end,item->>'id')
  from jsonb_array_elements(g.items_snapshot) item left join public.task_occurrences o on
    o.group_occurrence_id=g.id and o.group_item_id=(item->>'id')::uuid
    and (g.mode='reorder' or (g.selected_item_id=o.group_item_id and o.status<>'cancelled') or
      (o.status='cancelled' and not coalesce(o.cancellation_reason in ('choice_changed','group_schedule_edit'),false)))),'[]'::jsonb))
 from public.task_group_occurrences g where g.id=p_group_occurrence_id
$$;
create function private.own_group_family(p_group_occurrence_id uuid) returns uuid
language sql stable security definer set search_path='' as $$
 select g.family_id from public.task_group_occurrences g join public.families f on f.id=g.family_id
 where g.id=p_group_occurrence_id and g.cancelled_at is null and f.archived_at is null
   and private.identity_kind()='child' and g.child_profile_id=private.active_profile()
$$;
create function private.lock_own_group(p_group_occurrence_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare family uuid;
begin
 family:=private.own_group_family(p_group_occurrence_id);
 if family is null then return false; end if;
 perform 1 from public.families where id=family and archived_at is null for no key update;
 if not found or private.own_group_family(p_group_occurrence_id) is distinct from family then return false; end if;
 perform 1 from public.task_group_occurrences where id=p_group_occurrence_id and cancelled_at is null for update;
 if not found or private.own_group_family(p_group_occurrence_id) is distinct from family then return false; end if;
 perform 1 from public.task_occurrences where group_occurrence_id=p_group_occurrence_id order by id for update;
 return private.own_group_family(p_group_occurrence_id) is not distinct from family;
end $$;
-- Materialize exactly one immutable snapshot. Existing opportunity is reused
-- only for an explicitly cancelled-without-execution choice, not history.
create function private.materialize_group_item(p_group_occurrence_id uuid,p_item_id uuid,p_position integer default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare g public.task_group_occurrences%rowtype; item jsonb; existing public.task_occurrences%rowtype; target uuid; step jsonb; desired_position integer;
begin
 select * into strict g from public.task_group_occurrences where id=p_group_occurrence_id;
 select value into strict item from jsonb_array_elements(g.items_snapshot) where (value->>'id')::uuid=p_item_id;
 desired_position:=coalesce(p_position,(item->>'position')::integer);
 select * into existing from public.task_occurrences where group_occurrence_id=g.id and group_item_id=p_item_id for update;
 if existing.id is not null then
   if private.group_has_execution(g.id) or not coalesce(existing.status='pending' or
       (existing.status='cancelled' and existing.cancellation_reason in ('choice_changed','group_schedule_edit')),false)
   then raise exception 'group occurrence not eligible'; end if;
   target:=existing.id;
   update public.task_occurrences set status='pending',cancellation_reason=null,position=desired_position,
    scheduled_time=g.scheduled_time,day_period=g.day_period,title=item->>'title',description=item->>'description',
    category=item->>'category',icon_key=item->>'iconKey',duration_minutes=(item->>'durationMinutes')::integer,
    points=(item->>'points')::integer,confirmation_mode=item->>'confirmationMode',updated_at=clock_timestamp()
   where id=target and (status,cancellation_reason,position,scheduled_time,day_period,title,description,category,icon_key,duration_minutes,points,confirmation_mode)
     is distinct from ('pending'::text,null::text,desired_position,g.scheduled_time,g.day_period,item->>'title',item->>'description',
      item->>'category',item->>'iconKey',(item->>'durationMinutes')::integer,(item->>'points')::integer,item->>'confirmationMode');
 else
   insert into public.task_occurrences(task_id,child_profile_id,group_occurrence_id,group_item_id,group_id,position,
   scheduled_date,scheduled_time,day_period,title,description,category,icon_key,duration_minutes,points,confirmation_mode)
   values((item->>'taskId')::uuid,g.child_profile_id,g.id,p_item_id,g.group_id,desired_position,
   g.scheduled_date,g.scheduled_time,g.day_period,item->>'title',item->>'description',item->>'category',item->>'iconKey',
   (item->>'durationMinutes')::integer,(item->>'points')::integer,item->>'confirmationMode') returning id into target;
 end if;
 -- Preserve identical steps and IDs; replace edited untouched snapshots only.
 delete from public.task_occurrence_steps s where s.occurrence_id=target
 and not exists(select 1 from jsonb_array_elements(item->'steps') v where
   (v->>'sourceTaskStepId')::uuid=s.source_task_step_id and (v->>'position')::int=s.position
   and v->>'instruction'=s.instruction and (v->>'durationMinutes')::int is not distinct from s.duration_minutes);
 for step in select value from jsonb_array_elements(item->'steps') loop
   insert into public.task_occurrence_steps(occurrence_id,source_task_step_id,position,instruction,duration_minutes)
   values(target,(step->>'sourceTaskStepId')::uuid,(step->>'position')::integer,step->>'instruction',(step->>'durationMinutes')::integer)
   on conflict(occurrence_id,position) do nothing;
 end loop;
 return target;
end $$;
create function public.get_my_choices() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare child uuid; tz text; today date;
begin
 if private.identity_kind() is distinct from 'child' then return private.err('forbidden'); end if;
 child:=private.active_profile();
 select f.timezone into tz from public.profiles p join public.families f on f.id=p.child_family_id
 where p.id=child and p.kind='child' and p.archived_at is null and f.archived_at is null;
 if tz is null then return private.err('forbidden'); end if;
 today:=(statement_timestamp() at time zone tz)::date;
 return private.ok(jsonb_build_object('localDate',today,'timezone',tz,'groups',coalesce((
 select jsonb_agg(private.group_choice_summary(g.id) order by g.scheduled_time nulls last,g.id)
 from public.task_group_occurrences g where g.child_profile_id=child and g.scheduled_date=today and g.cancelled_at is null),'[]'::jsonb)));
end $$;

-- Compare-and-swap expected selection: concurrent first choices cannot silently
-- replace one another. A deliberate change before start supplies current item.
create function public.choose_my_group_item(p_group_occurrence_id uuid,p_item_id uuid,p_expected_selected_item_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.task_group_occurrences%rowtype; active_occurrence uuid; ts timestamptz;
begin
 if not private.lock_own_group(p_group_occurrence_id) then return private.err('forbidden'); end if;
 select * into g from public.task_group_occurrences where id=p_group_occurrence_id;
 if g.mode<>'choose_one' or g.scheduled_date<(statement_timestamp() at time zone (select timezone from public.families where id=g.family_id))::date
 then return private.err('invalid_state'); end if;
 if not exists(select 1 from jsonb_array_elements(g.items_snapshot) v where (v->>'id')::uuid=p_item_id)
 then return private.err('forbidden'); end if;
 -- An explicitly cancelled historical item is not a new selectable opportunity.
 if exists(select 1 from public.task_occurrences o where o.group_occurrence_id=g.id and o.group_item_id=p_item_id
   and o.status='cancelled' and not coalesce(o.cancellation_reason in ('choice_changed','group_schedule_edit'),false))
 then return private.err('invalid_state'); end if;
 if g.selected_item_id=p_item_id then return private.ok(private.group_choice_summary(g.id)); end if;
 if g.selected_item_id is distinct from p_expected_selected_item_id then return private.err('conflict'); end if;
 if private.group_has_execution(g.id) then return private.err('invalid_state'); end if;
 ts:=clock_timestamp();
 if g.selected_item_id is not null then
   update public.task_occurrences set status='cancelled',cancellation_reason='choice_changed',updated_at=ts
   where group_occurrence_id=g.id and group_item_id=g.selected_item_id and status='pending';
   if not found then return private.err('invalid_state'); end if;
 end if;
 active_occurrence:=private.materialize_group_item(g.id,p_item_id);
 update public.task_group_occurrences set selected_item_id=p_item_id,selected_at=ts,selected_by=private.active_profile(),updated_at=ts where id=g.id;
 return private.ok(private.group_choice_summary(g.id));
end $$;

-- Keep started/completed positions untouched; reorder the exact remaining
-- pending set into its existing slots. Never edit definitions or task points.
create function public.reorder_my_group(p_group_occurrence_id uuid,p_ordered_item_ids uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g public.task_group_occurrences%rowtype; pending uuid[]; positions integer[]; ts timestamptz;
begin
 if not private.lock_own_group(p_group_occurrence_id) then return private.err('forbidden'); end if;
 select * into g from public.task_group_occurrences where id=p_group_occurrence_id;
 if g.mode<>'reorder' or g.scheduled_date<(statement_timestamp() at time zone (select timezone from public.families where id=g.family_id))::date
 then return private.err('invalid_state'); end if;
 select array_agg(group_item_id order by position),array_agg(position order by position) into pending,positions
 from public.task_occurrences where group_occurrence_id=g.id and status='pending'
   and started_at is null and started_by is null and submitted_at is null and submitted_by is null and confirmed_at is null and confirmed_by is null
   and not exists(select 1 from public.task_occurrence_steps s where s.occurrence_id=task_occurrences.id and s.done_at is not null);
 if p_ordered_item_ids is null or cardinality(p_ordered_item_ids)<2 or cardinality(p_ordered_item_ids)>50
   or cardinality(p_ordered_item_ids) is distinct from cardinality(pending)
   or not (p_ordered_item_ids @> pending and p_ordered_item_ids <@ pending) then return private.err('validation_error'); end if;
 if p_ordered_item_ids=pending then return private.ok(private.group_choice_summary(g.id)); end if;
 ts:=clock_timestamp();
 -- Partial unique index protects active positions. Move only affected pending
 -- rows to unused temporary positions before assigning their final slots.
 update public.task_occurrences o set position=o.position+100 where o.group_occurrence_id=g.id
   and o.group_item_id=any(p_ordered_item_ids);
 update public.task_occurrences o set position=positions[ord.n::integer],updated_at=ts
 from unnest(p_ordered_item_ids) with ordinality ord(item_id,n)
 where o.group_occurrence_id=g.id and o.group_item_id=ord.item_id and o.position<>positions[ord.n::integer];
 update public.task_group_occurrences set updated_at=ts where id=g.id;
 return private.ok(private.group_choice_summary(g.id));
end $$;
revoke execute on function private.group_item_snapshot(uuid),private.group_has_execution(uuid),private.group_choice_summary(uuid),
 private.own_group_family(uuid),private.lock_own_group(uuid),private.materialize_group_item(uuid,uuid,integer) from public,anon,authenticated;
revoke execute on function public.get_my_choices(),public.choose_my_group_item(uuid,uuid,uuid),public.reorder_my_group(uuid,uuid[])
 from public,anon,authenticated;
grant execute on function public.get_my_choices(),public.choose_my_group_item(uuid,uuid,uuid),public.reorder_my_group(uuid,uuid[]) to authenticated;

-- B09 guardian-specific opt-in for reusing an independently scheduled task.
-- This setting is not a child preference and never changes existing occurrences.
create table private.task_overlap_preferences (
 guardian_profile_id uuid primary key references public.profiles(id),
 allow_overlap boolean not null default true, updated_at timestamptz not null default now()
);
create table private.task_overlap_authorizations (
 id uuid primary key default gen_random_uuid(), family_id uuid not null references public.families(id),
 group_id uuid not null, task_id uuid not null, child_profile_id uuid not null,
 first_date date not null, last_date date, weekdays smallint[] not null,
 approved_by uuid not null references public.profiles(id), approved_at timestamptz not null default clock_timestamp(),
 retired_at timestamptz,
 foreign key(group_id,family_id) references public.task_groups(id,family_id),
 foreign key(task_id,family_id) references public.tasks(id,family_id),
 foreign key(child_profile_id,family_id) references public.profiles(id,child_family_id),
 check(last_date is null or last_date>=first_date),
 check(cardinality(weekdays) between 1 and 7 and array_position(weekdays,null) is null and weekdays <@ array[1,2,3,4,5,6,7]::smallint[])
);
create unique index task_overlap_authorization_active on private.task_overlap_authorizations(group_id,task_id,child_profile_id) where retired_at is null;
alter table private.task_overlap_preferences enable row level security;
alter table private.task_overlap_authorizations enable row level security;
revoke all on private.task_overlap_preferences,private.task_overlap_authorizations from public,anon,authenticated;

create function private.live_guardian_profile() returns uuid
language sql stable security definer set search_path='' as $$
 select p.id from public.profiles p where p.id=private.active_profile() and p.kind='guardian'
 and exists(select 1 from public.family_memberships m join public.families f on f.id=m.family_id
 where m.guardian_profile_id=p.id and m.revoked_at is null and f.archived_at is null)
$$;
create function public.get_my_task_overlap_preference() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid; allowed boolean;
begin
 actor:=private.live_guardian_profile();
 if actor is null then return private.err('forbidden'); end if;
 select allow_overlap into allowed from private.task_overlap_preferences where guardian_profile_id=actor;
 return private.ok(jsonb_build_object('allowOverlap',coalesce(allowed,true)));
end $$;
create function public.set_my_task_overlap_preference(p_allow_overlap boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid;
begin
 actor:=private.live_guardian_profile();
 if actor is null then return private.err('forbidden'); end if;
 if p_allow_overlap is null then return private.err('validation_error'); end if;
 insert into private.task_overlap_preferences(guardian_profile_id,allow_overlap) values(actor,p_allow_overlap)
 on conflict(guardian_profile_id) do update set allow_overlap=excluded.allow_overlap,updated_at=clock_timestamp();
 return private.ok(jsonb_build_object('allowOverlap',p_allow_overlap));
end $$;

-- Intersection of two recurring civil-date windows in the family timezone.
-- A weekly schedule repeats in seven days: a bounded scan finds the first
-- and last actual date, even if the conflict begins well beyond the horizon.
create function private.task_overlap_window(lo date,hi date,common_days smallint[])
returns table(first_date date,last_date date,weekdays smallint[])
language sql immutable set search_path='' as $$
 with days as (
  select lo+n as d from generate_series(0,6) n
  where lo is not null and (hi is null or lo+n<=hi)
    and extract(isodow from lo+n)::smallint=any(common_days)
 ), last_days as (
  select hi-n as d from generate_series(0,6) n
  where hi is not null and hi-n>=lo and extract(isodow from hi-n)::smallint=any(common_days)
 )
 select min(d),case when hi is null then null else (select max(d) from last_days) end,
    array_agg(extract(isodow from d)::smallint order by extract(isodow from d)::smallint)
 from days having count(*)>0
$$;
create function private.family_task_overlaps(p_family_id uuid,p_today date)
returns table(group_id uuid,task_id uuid,child_profile_id uuid,first_date date,last_date date,weekdays smallint[])
language sql stable security definer set search_path='' as $$
 select g.id,t.id,ga.child_profile_id,w.first_date,w.last_date,w.weekdays
 from public.task_groups g join public.task_group_items i on i.group_id=g.id and i.archived_at is null
 join public.task_group_assignments ga on ga.group_id=g.id and ga.archived_at is null
 join public.tasks t on t.id=i.task_id and t.family_id=g.family_id and t.archived_at is null
 join public.task_assignments a on a.task_id=t.id and a.child_profile_id=ga.child_profile_id and a.archived_at is null
 join public.profiles p on p.id=ga.child_profile_id and p.child_family_id=g.family_id and p.archived_at is null
 cross join lateral private.task_overlap_window(
   greatest(p_today,g.starts_on,ga.starts_on,t.starts_on,a.starts_on),
   least(case when g.recurrence='once' then g.starts_on else g.ends_on end,ga.ends_on,
         case when t.recurrence='once' then t.starts_on else t.ends_on end,a.ends_on),
   array(select d::smallint from generate_series(1,7) d where
     (g.recurrence='daily' or (g.recurrence='weekly' and d::smallint=any(g.weekdays)) or
       (g.recurrence='once' and d=extract(isodow from g.starts_on)))
     and (t.recurrence='daily' or (t.recurrence='weekly' and d::smallint=any(t.weekdays)) or
       (t.recurrence='once' and d=extract(isodow from t.starts_on))))
 ) w
 where g.family_id=p_family_id and g.archived_at is null
$$;
-- Call after all prospective schedule changes, BEFORE reconciliation; an
-- exception must escape to the RPC's typed handler and rollback all edits.
-- A preference toggle holds only its own row, so family-first schedule locks
-- cannot deadlock with settings changes. All new overlap is attributed to the
-- current guardian, not the guardian who previously edited a group.
create function private.enforce_family_task_overlaps(p_family_id uuid,p_actor uuid,p_allow_new boolean) returns void
language plpgsql security definer set search_path='' as $$
declare allowed boolean; today date; conflict_row record; existing private.task_overlap_authorizations%rowtype; subset boolean;
begin
 if p_actor is distinct from private.active_profile() or not coalesce(private.is_active_guardian(p_family_id),false)
 then raise exception using errcode='P0910',message='overlap actor not authorized'; end if;
 insert into private.task_overlap_preferences(guardian_profile_id) values(p_actor) on conflict do nothing;
 select allow_overlap into allowed from private.task_overlap_preferences where guardian_profile_id=p_actor for update;
 select (clock_timestamp() at time zone timezone)::date into today from public.families where id=p_family_id;
 for conflict_row in select * from private.family_task_overlaps(p_family_id,today) order by group_id,task_id,child_profile_id loop
   select * into existing from private.task_overlap_authorizations where family_id=p_family_id
    and group_id=conflict_row.group_id and task_id=conflict_row.task_id and child_profile_id=conflict_row.child_profile_id
    and retired_at is null for update;
   subset:=existing.id is not null and conflict_row.first_date>=existing.first_date
    and (existing.last_date is null or (conflict_row.last_date is not null and conflict_row.last_date<=existing.last_date))
    and conflict_row.weekdays<@existing.weekdays;
   if subset then
     -- Shrink grandfathered coverage; no new authorization or history rewrite.
     update private.task_overlap_authorizations set first_date=conflict_row.first_date,last_date=conflict_row.last_date,weekdays=conflict_row.weekdays
     where id=existing.id and (first_date,last_date,weekdays) is distinct from (conflict_row.first_date,conflict_row.last_date,conflict_row.weekdays);
   else
     if not (p_allow_new and allowed) then raise exception using errcode='P0910',message='new task overlap denied'; end if;
     if existing.id is not null then update private.task_overlap_authorizations set retired_at=clock_timestamp() where id=existing.id; end if;
     insert into private.task_overlap_authorizations(family_id,group_id,task_id,child_profile_id,first_date,last_date,weekdays,approved_by)
     values(p_family_id,conflict_row.group_id,conflict_row.task_id,conflict_row.child_profile_id,conflict_row.first_date,conflict_row.last_date,conflict_row.weekdays,p_actor);
   end if;
 end loop;
 update private.task_overlap_authorizations a set retired_at=clock_timestamp()
 where a.family_id=p_family_id and a.retired_at is null and not exists(
  select 1 from private.family_task_overlaps(p_family_id,today) w where w.group_id=a.group_id and w.task_id=a.task_id and w.child_profile_id=a.child_profile_id);
end $$;
revoke execute on function private.live_guardian_profile(),private.task_overlap_window(date,date,smallint[]),
 private.family_task_overlaps(uuid,date),private.enforce_family_task_overlaps(uuid,uuid,boolean)
 from public,anon,authenticated;
revoke execute on function public.get_my_task_overlap_preference(),public.set_my_task_overlap_preference(boolean) from public,anon,authenticated;
grant execute on function public.get_my_task_overlap_preference(),public.set_my_task_overlap_preference(boolean) to authenticated;


-- Reconcile only present/future sessions with no execution. Existing choices
-- survive unchanged item membership and never apply new content after start.
create function private.reconcile_task_group(p_group_id uuid,p_horizon integer,p_today date default null) returns integer
language plpgsql security definer set search_path='' as $$
declare g public.task_groups%rowtype; today date; end_day date; snapshot jsonb; current_session public.task_group_occurrences%rowtype;
 target record; item jsonb; selected uuid; old_ids uuid[]; new_ids uuid[]; changed_order boolean; pos integer;
 initial_count integer; final_count integer; ts timestamptz;
begin
 if p_horizon not between 1 and 90 then raise exception 'invalid horizon'; end if;
 select * into g from public.task_groups where id=p_group_id for update;
 if not found then return 0; end if;
 select coalesce(p_today,(clock_timestamp() at time zone timezone)::date) into today from public.families where id=g.family_id;
 end_day:=today+p_horizon-1;
 select count(*)::integer into initial_count from public.task_occurrences where group_id=g.id;
 perform 1 from public.task_group_occurrences where group_id=g.id and scheduled_date>=today order by id for update;
 perform 1 from public.task_occurrences where group_id=g.id and scheduled_date>=today order by id for update;
 -- Pending sessions outside current recurrence/assignments can be cancelled.
 for current_session in select * from public.task_group_occurrences o where o.group_id=g.id and o.scheduled_date>=today
  and o.cancelled_at is null and (g.archived_at is not null or not exists(
   select 1 from public.task_group_assignments a join public.profiles p on p.id=a.child_profile_id and p.archived_at is null
   where a.group_id=g.id and a.child_profile_id=o.child_profile_id and a.archived_at is null
   and o.scheduled_date>=greatest(g.starts_on,a.starts_on)
   and (g.ends_on is null or o.scheduled_date<=g.ends_on) and (a.ends_on is null or o.scheduled_date<=a.ends_on)
   and (g.recurrence='daily' or (g.recurrence='once' and o.scheduled_date=g.starts_on)
   or (g.recurrence='weekly' and extract(isodow from o.scheduled_date)::smallint=any(g.weekdays)))))
 loop
  if private.group_has_execution(current_session.id) then continue; end if;
  ts:=clock_timestamp();
  update public.task_occurrences set status='cancelled',cancellation_reason=case when g.archived_at is null then 'group_schedule_edit' else 'group_archived' end,updated_at=ts
   where group_occurrence_id=current_session.id and status='pending';
  update public.task_group_occurrences set cancelled_at=ts,cancellation_reason=case when g.archived_at is null then 'group_schedule_edit' else 'group_archived' end,updated_at=ts
   where id=current_session.id;
 end loop;
 if g.archived_at is not null then return 0; end if;
 snapshot:=private.group_item_snapshot(g.id);
 if (g.mode='choose_one' and jsonb_array_length(snapshot)<>3) or
    (g.mode='reorder' and jsonb_array_length(snapshot) not between 2 and 50)
 then raise exception 'group item cardinality'; end if;
 select array_agg((v->>'id')::uuid order by (v->>'position')::int) into new_ids from jsonb_array_elements(snapshot) v;
 for target in select a.id assignment_id,a.child_profile_id,d.day::date day_date
  from public.task_group_assignments a join public.profiles p on p.id=a.child_profile_id and p.archived_at is null
  cross join lateral generate_series(today::timestamp,end_day::timestamp,interval '1 day') d(day)
  where a.group_id=g.id and a.archived_at is null and d.day::date>=greatest(g.starts_on,a.starts_on)
   and (g.ends_on is null or d.day::date<=g.ends_on) and (a.ends_on is null or d.day::date<=a.ends_on)
   and (g.recurrence='daily' or (g.recurrence='once' and d.day::date=g.starts_on)
      or (g.recurrence='weekly' and extract(isodow from d.day::date)::smallint=any(g.weekdays)))
  order by a.child_profile_id,d.day
 loop
  select * into current_session from public.task_group_occurrences where group_id=g.id and child_profile_id=target.child_profile_id and scheduled_date=target.day_date for update;
  if current_session.id is null then
   insert into public.task_group_occurrences(group_assignment_id,group_id,family_id,child_profile_id,scheduled_date,scheduled_time,day_period,title,mode,items_snapshot)
   values(target.assignment_id,g.id,g.family_id,target.child_profile_id,target.day_date,g.scheduled_time,g.day_period,g.title,g.mode,snapshot)
   returning * into current_session;
   changed_order:=true; selected:=null;
  else
   if private.group_has_execution(current_session.id) or current_session.cancellation_reason='group_archived' then continue; end if;
   select array_agg((v->>'id')::uuid order by (v->>'position')::int) into old_ids from jsonb_array_elements(current_session.items_snapshot) v;
   changed_order:=current_session.mode<>g.mode or old_ids is distinct from new_ids;
   selected:=case when g.mode='choose_one' and current_session.mode='choose_one' and current_session.selected_item_id=any(new_ids) then current_session.selected_item_id else null end;
   -- A removed or no-longer-selected old opportunity remains cancelled history.
   update public.task_occurrences set status='cancelled',cancellation_reason='group_schedule_edit',updated_at=clock_timestamp()
   where group_occurrence_id=current_session.id and status='pending'
     and (not(group_item_id=any(new_ids)) or (g.mode='choose_one' and group_item_id is distinct from selected));
   -- If the approved definition changed order/membership, reset only untouched
   -- active slots. Temporary positions avoid immediate partial UQ collision.
   if g.mode='reorder' and changed_order then
    update public.task_occurrences set position=position+100 where group_occurrence_id=current_session.id and status='pending';
   end if;
   update public.task_group_occurrences set group_assignment_id=target.assignment_id,scheduled_time=g.scheduled_time,
    day_period=g.day_period,title=g.title,mode=g.mode,items_snapshot=snapshot,selected_item_id=selected,
    selected_at=case when selected is null then null else selected_at end,
    selected_by=case when selected is null then null else selected_by end,
    cancelled_at=null,cancellation_reason=null,updated_at=clock_timestamp()
   where id=current_session.id and (group_assignment_id,scheduled_time,day_period,title,mode,items_snapshot,selected_item_id,cancelled_at)
      is distinct from (target.assignment_id,g.scheduled_time,g.day_period,g.title,g.mode,snapshot,selected,null::timestamptz);
  end if;
  if g.mode='reorder' then
   for item in select value from jsonb_array_elements(snapshot) loop
    -- NULL/other cancellation provenance is not a schedule-edit restoration.
    -- Leave that historical opportunity intact while reconciling eligible items.
    if exists(select 1 from public.task_occurrences o where o.group_occurrence_id=current_session.id
      and o.group_item_id=(item->>'id')::uuid and o.status='cancelled'
      and not coalesce(o.cancellation_reason in ('choice_changed','group_schedule_edit'),false)) then continue; end if;
    pos:=(item->>'position')::int;
    if not changed_order then
     select coalesce((select o.position from public.task_occurrences o where o.group_occurrence_id=current_session.id
       and o.group_item_id=(item->>'id')::uuid and (o.status='pending' or
         (o.status='cancelled' and o.cancellation_reason='group_schedule_edit'))),pos) into pos;
    end if;
    perform private.materialize_group_item(current_session.id,(item->>'id')::uuid,pos);
   end loop;
  elsif selected is not null and not exists(select 1 from public.task_occurrences o
    where o.group_occurrence_id=current_session.id and o.group_item_id=selected and o.status='cancelled'
      and not coalesce(o.cancellation_reason in ('choice_changed','group_schedule_edit'),false)) then
   perform private.materialize_group_item(current_session.id,selected);
  end if;
 end loop;
 select count(*)::integer into final_count from public.task_occurrences where group_id=g.id;
 return final_count-initial_count;
end $$;
create function private.refresh_task_groups_for_definition(p_task_id uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer; count_rows integer:=0;
begin
 select horizon_days into horizon from private.task_generation_policy;
 for target in select distinct i.group_id from public.task_group_items i join public.task_groups g on g.id=i.group_id
  where i.task_id=p_task_id and i.archived_at is null and g.archived_at is null order by i.group_id loop
  count_rows:=count_rows+private.reconcile_task_group(target,horizon);
 end loop;
 return count_rows;
end $$;
revoke execute on function private.reconcile_task_group(uuid,integer,date),private.refresh_task_groups_for_definition(uuid) from public,anon,authenticated;


-- Group-only content uses the same Task definitions and steps without an
-- artificial individual assignment. Scheduling is solely the group schedule.
alter table public.tasks add column group_only boolean not null default false;

create function private.group_template_summary(p_task_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'title',t.title,'description',t.description,'category',t.category,
  'iconKey',t.icon_key,'durationMinutes',t.duration_minutes,'points',t.points,'confirmationMode',t.confirmation_mode,
  'groupOnly',t.group_only,'steps',coalesce((select jsonb_agg(jsonb_build_object('instruction',s.instruction,
    'durationMinutes',s.duration_minutes) order by s.position) from public.task_steps s where s.task_id=t.id and s.archived_at is null),'[]'::jsonb))
 from public.tasks t where t.id=p_task_id
$$;
create function public.list_group_task_templates(p_family_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
 return private.ok(coalesce((select jsonb_agg(private.group_template_summary(t.id) order by t.created_at,t.id)
  from public.tasks t where t.family_id=p_family_id and t.archived_at is null),'[]'::jsonb));
end $$;
-- Saving a new template uses no child IDs or timing supplied by the client.
-- Existing individual definitions are reusable but edited via B06.
create function public.save_group_task_template(p_family_id uuid,p_task_id uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; target uuid; ts timestamptz; local_day date; normalized_steps jsonb; step jsonb; position integer:=0;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile();
 if p_input is null or jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'steps') is distinct from 'array'
 then return private.err('validation_error'); end if;
 if jsonb_array_length(p_input->'steps')>50 or jsonb_typeof(p_input->'title') is distinct from 'string'
 or (p_input->>'description' is not null and jsonb_typeof(p_input->'description') is distinct from 'string')
 or jsonb_typeof(p_input->'points') is distinct from 'number'
 or (p_input->>'durationMinutes' is not null and jsonb_typeof(p_input->'durationMinutes') is distinct from 'number')
 or exists(select 1 from jsonb_array_elements(p_input->'steps') s(value) where jsonb_typeof(s.value) is distinct from 'object'
   or jsonb_typeof(s.value->'instruction') is distinct from 'string' or (s.value->>'durationMinutes' is not null and jsonb_typeof(s.value->'durationMinutes') is distinct from 'number'))
 then return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(jsonb_build_object('instruction',private.task_trim(value->>'instruction'),
  'durationMinutes',(value->>'durationMinutes')::integer) order by ord),'[]'::jsonb) into normalized_steps
 from jsonb_array_elements(p_input->'steps') with ordinality as input(value,ord);
 if p_task_id is null then
  -- Existing table scheduling columns are required for individual definitions;
  -- group-only discriminator prevents these internal values from generating or
  -- exposing an individual schedule.
  select (clock_timestamp() at time zone timezone)::date into local_day from public.families where id=p_family_id;
  insert into public.tasks(family_id,title,description,category,icon_key,duration_minutes,points,confirmation_mode,
    recurrence,starts_on,day_period,created_by,group_only)
  values(p_family_id,private.task_trim(p_input->>'title'),nullif(private.task_trim(p_input->>'description'),''),
    p_input->>'category',p_input->>'iconKey',(p_input->>'durationMinutes')::integer,(p_input->>'points')::integer,
    p_input->>'confirmationMode','once',local_day,'morning',actor,true) returning id into target;
 else
  select id into target from public.tasks where id=p_task_id and family_id=p_family_id and group_only and archived_at is null for update;
  if target is null then return private.err('forbidden'); end if;
  update public.tasks set title=private.task_trim(p_input->>'title'),description=nullif(private.task_trim(p_input->>'description'),''),
    category=p_input->>'category',icon_key=p_input->>'iconKey',duration_minutes=(p_input->>'durationMinutes')::integer,
    points=(p_input->>'points')::integer,confirmation_mode=p_input->>'confirmationMode',updated_at=clock_timestamp()
  where id=target;
 end if;
 if coalesce((select jsonb_agg(jsonb_build_object('instruction',s.instruction,'durationMinutes',s.duration_minutes) order by s.position)
 from public.task_steps s where s.task_id=target and s.archived_at is null),'[]'::jsonb) is distinct from normalized_steps then
  update public.task_steps set archived_at=clock_timestamp() where task_id=target and archived_at is null;
  for step in select value from jsonb_array_elements(normalized_steps) loop
   position:=position+1;
   insert into public.task_steps(task_id,position,instruction,duration_minutes)
   values(target,position,private.task_trim(step->>'instruction'),(step->>'durationMinutes')::integer);
  end loop;
 end if;
 perform private.refresh_task_groups_for_definition(target);
 return private.ok(private.group_template_summary(target));
 exception when invalid_text_representation or numeric_value_out_of_range or check_violation or not_null_violation
 then return private.err('validation_error');
end $$;
revoke execute on function private.group_template_summary(uuid) from public,anon,authenticated;
revoke execute on function public.list_group_task_templates(uuid),public.save_group_task_template(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.list_group_task_templates(uuid),public.save_group_task_template(uuid,uuid,jsonb) to authenticated;


create function private.task_group_summary(p_group_id uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',g.id,'familyId',g.family_id,'title',g.title,'mode',g.mode,'recurrence',g.recurrence,
 'startsOn',g.starts_on,'endsOn',g.ends_on,'weekdays',g.weekdays,
 'scheduledTime',case when g.scheduled_time is null then null else substring(g.scheduled_time::text from 1 for 5) end,'dayPeriod',g.day_period,
 'childIds',coalesce((select jsonb_agg(a.child_profile_id order by a.child_profile_id) from public.task_group_assignments a where a.group_id=g.id and a.archived_at is null),'[]'::jsonb),
 'itemTaskIds',coalesce((select jsonb_agg(i.task_id order by i.position) from public.task_group_items i where i.group_id=g.id and i.archived_at is null),'[]'::jsonb))
 from public.task_groups g where g.id=p_group_id
$$;
create function public.list_task_groups(p_family_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
 return private.ok(coalesce((select jsonb_agg(private.task_group_summary(g.id) order by g.created_at,g.id)
 from public.task_groups g where g.family_id=p_family_id and g.archived_at is null),'[]'::jsonb));
end $$;
create function public.save_task_group(p_family_id uuid,p_group_id uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; target uuid; children uuid[]; item_tasks uuid[]; v_weekdays smallint[]; start_date date; end_date date;
 horizon integer; current_tasks uuid[]; ts timestamptz;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile();
 if p_input is null or jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'childIds') is distinct from 'array'
  or jsonb_typeof(p_input->'itemTaskIds') is distinct from 'array' or jsonb_typeof(p_input->'title') is distinct from 'string'
 then return private.err('validation_error'); end if;
 if p_input->>'mode' is null or p_input->>'mode' not in ('choose_one','reorder')
  or jsonb_array_length(p_input->'childIds') not between 1 and 100
  or (p_input->>'mode'='choose_one' and jsonb_array_length(p_input->'itemTaskIds')<>3)
  or (p_input->>'mode'='reorder' and jsonb_array_length(p_input->'itemTaskIds') not between 2 and 50)
  or exists(select 1 from jsonb_array_elements(p_input->'childIds') v where jsonb_typeof(v) is distinct from 'string')
  or exists(select 1 from jsonb_array_elements(p_input->'itemTaskIds') v where jsonb_typeof(v) is distinct from 'string')
 then return private.err('validation_error'); end if;
 select array_agg(value::uuid order by ordinality) into children from jsonb_array_elements_text(p_input->'childIds') with ordinality;
 select array_agg(value::uuid order by ordinality) into item_tasks from jsonb_array_elements_text(p_input->'itemTaskIds') with ordinality;
 if cardinality(children)<>(select count(distinct v) from unnest(children) v) or
   cardinality(item_tasks)<>(select count(distinct v) from unnest(item_tasks) v) then return private.err('validation_error'); end if;
 if exists(select 1 from unnest(children) c(id) where not exists(select 1 from public.profiles p where p.id=c.id and p.kind='child' and p.child_family_id=p_family_id and p.archived_at is null))
 or exists(select 1 from unnest(item_tasks) t(id) where not exists(select 1 from public.tasks x where x.id=t.id and x.family_id=p_family_id and x.archived_at is null))
 then return private.err('forbidden'); end if;
 if p_input->>'recurrence'='weekly' then
  if jsonb_typeof(p_input->'weekdays') is distinct from 'array' then return private.err('validation_error'); end if;
  if exists(select 1 from jsonb_array_elements(p_input->'weekdays') d(value) where case when jsonb_typeof(d.value)='number'
     then d.value::numeric not between 1 and 7 or trunc(d.value::numeric)<>d.value::numeric else true end)
  then return private.err('validation_error'); end if;
  select array_agg(distinct value::numeric::smallint order by value::numeric::smallint) into v_weekdays from jsonb_array_elements(p_input->'weekdays');
  if v_weekdays is null or cardinality(v_weekdays)<>jsonb_array_length(p_input->'weekdays') then return private.err('validation_error'); end if;
 elsif p_input->>'weekdays' is not null then return private.err('validation_error'); end if;
 if (p_input->>'scheduledTime' is not null and (jsonb_typeof(p_input->'scheduledTime') is distinct from 'string'
  or p_input->>'scheduledTime' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 or p_input->>'startsOn' is null or p_input->>'startsOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 or (p_input->>'endsOn' is not null and p_input->>'endsOn' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
 then return private.err('validation_error'); end if;
 start_date:=(p_input->>'startsOn')::date; end_date:=(p_input->>'endsOn')::date; ts:=clock_timestamp();
 if p_group_id is null then
  insert into public.task_groups(family_id,title,mode,recurrence,starts_on,ends_on,weekdays,scheduled_time,day_period,created_by)
  values(p_family_id,private.task_trim(p_input->>'title'),p_input->>'mode',p_input->>'recurrence',start_date,end_date,v_weekdays,
  (p_input->>'scheduledTime')::time,p_input->>'dayPeriod',actor) returning id into target;
 else
  select id into target from public.task_groups where id=p_group_id and family_id=p_family_id and archived_at is null for update;
  if target is null then return private.err('forbidden'); end if;
  update public.task_groups set title=private.task_trim(p_input->>'title'),mode=p_input->>'mode',recurrence=p_input->>'recurrence',
   starts_on=start_date,ends_on=end_date,weekdays=v_weekdays,scheduled_time=(p_input->>'scheduledTime')::time,
   day_period=p_input->>'dayPeriod',updated_at=ts where id=target;
 end if;
 update public.task_group_assignments set archived_at=ts where group_id=target and archived_at is null and not(child_profile_id=any(children));
 update public.task_group_assignments set starts_on=start_date,ends_on=end_date where group_id=target and archived_at is null;
 insert into public.task_group_assignments(group_id,family_id,child_profile_id,starts_on,ends_on,created_by)
 select target,p_family_id,c.id,start_date,end_date,actor from unnest(children) c(id)
 where not exists(select 1 from public.task_group_assignments a where a.group_id=target and a.child_profile_id=c.id and a.archived_at is null);
 select array_agg(task_id order by position) into current_tasks from public.task_group_items where group_id=target and archived_at is null;
 if current_tasks is distinct from item_tasks then
   update public.task_group_items set archived_at=ts where group_id=target and archived_at is null and not(task_id=any(item_tasks));
   update public.task_group_items set position=position+100 where group_id=target and archived_at is null;
   update public.task_group_items i set position=d.n::int from unnest(item_tasks) with ordinality d(task_id,n)
    where i.group_id=target and i.task_id=d.task_id and i.archived_at is null;
   insert into public.task_group_items(group_id,family_id,task_id,position)
   select target,p_family_id,d.task_id,d.n::int from unnest(item_tasks) with ordinality d(task_id,n)
    where not exists(select 1 from public.task_group_items i where i.group_id=target and i.task_id=d.task_id and i.archived_at is null);
 end if;
 perform private.enforce_family_task_overlaps(p_family_id,actor,true);
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task_group(target,horizon);
 return private.ok(private.task_group_summary(target));
 exception when sqlstate 'P0910' then return private.err('conflict');
 when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format or check_violation or not_null_violation
 then return private.err('validation_error');
end $$;
create function public.archive_task_group(p_family_id uuid,p_group_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 select id into target from public.task_groups where id=p_group_id and family_id=p_family_id for update;
 if target is null then return private.err('forbidden'); end if;
 update public.task_groups set archived_at=coalesce(archived_at,clock_timestamp()) where id=target;
 update public.task_group_assignments set archived_at=coalesce(archived_at,clock_timestamp()) where group_id=target;
 perform private.enforce_family_task_overlaps(p_family_id,private.active_profile(),false);
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task_group(target,horizon);
 return private.ok(null);
 exception when sqlstate 'P0910' then return private.err('conflict');
end $$;
revoke execute on function private.task_group_summary(uuid) from public,anon,authenticated;
revoke execute on function public.list_task_groups(uuid),public.save_task_group(uuid,uuid,jsonb),public.archive_task_group(uuid,uuid) from public,anon,authenticated;
grant execute on function public.list_task_groups(uuid),public.save_task_group(uuid,uuid,jsonb),public.archive_task_group(uuid,uuid) to authenticated;

create or replace function public.list_task_definitions(p_family_id uuid,p_child_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
 if p_child_id is not null and not exists(select 1 from public.profiles where id=p_child_id and kind='child' and child_family_id=p_family_id and archived_at is null) then return private.err('forbidden'); end if;
 return private.ok(coalesce((select jsonb_agg(private.task_summary(t.id) order by t.created_at,t.id) from public.tasks t
 where t.family_id=p_family_id and not t.group_only and t.archived_at is null and (p_child_id is null or exists(select 1 from public.task_assignments a where a.task_id=t.id and a.child_profile_id=p_child_id and a.archived_at is null))),'[]'::jsonb));
end $$;

create or replace function public.save_task_definition(p_family_id uuid,p_task_id uuid,p_input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; target uuid; children uuid[]; v_weekdays smallint[]; normalized_steps jsonb; step jsonb; position integer:=0; horizon integer; start_date date; end_date date;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile();
 if p_input is null or jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'childIds') is distinct from 'array' or jsonb_typeof(p_input->'steps') is distinct from 'array'
 then return private.err('validation_error'); end if;
 if jsonb_array_length(p_input->'childIds') not between 1 and 100 or jsonb_array_length(p_input->'steps')>50
 or jsonb_typeof(p_input->'title') is distinct from 'string' or jsonb_typeof(p_input->'points') is distinct from 'number'
 or (p_input->>'description' is not null and jsonb_typeof(p_input->'description') is distinct from 'string')
 or (p_input->>'durationMinutes' is not null and jsonb_typeof(p_input->'durationMinutes') is distinct from 'number')
 or exists(select 1 from jsonb_array_elements(p_input->'steps') s(value) where jsonb_typeof(s.value) is distinct from 'object'
   or jsonb_typeof(s.value->'instruction') is distinct from 'string' or (s.value->>'durationMinutes' is not null and jsonb_typeof(s.value->'durationMinutes') is distinct from 'number'))
 then return private.err('validation_error'); end if;
 select array_agg(distinct value::uuid) into children from jsonb_array_elements_text(p_input->'childIds');
 if cardinality(children)<>jsonb_array_length(p_input->'childIds') or exists(select 1 from unnest(children) c(id)
 where not exists(select 1 from public.profiles p where p.id=c.id and p.kind='child' and p.child_family_id=p_family_id and p.archived_at is null)) then return private.err('forbidden'); end if;
 if p_input->>'recurrence'='weekly' then
   if jsonb_typeof(p_input->'weekdays') is distinct from 'array' then return private.err('validation_error'); end if;
   -- Validate JSON number type and integral 1..7 before casting. PostgreSQL
   -- numeric-to-integer casts round, so check truncation explicitly.
   if exists(select 1 from jsonb_array_elements(p_input->'weekdays') d(value)
     where case when jsonb_typeof(d.value)='number' then
       d.value::numeric not between 1 and 7 or trunc(d.value::numeric)<>d.value::numeric
       else true end) then return private.err('validation_error'); end if;
   select array_agg(distinct value::numeric::smallint order by value::numeric::smallint) into v_weekdays from jsonb_array_elements(p_input->'weekdays');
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
 select id into target from public.tasks where id=p_task_id and family_id=p_family_id and not group_only and archived_at is null for update;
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
 perform private.enforce_family_task_overlaps(p_family_id,actor,true);
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task(target,horizon);
 perform private.refresh_task_groups_for_definition(target);
 return private.ok(private.task_summary(target));
exception when sqlstate 'P0910' then return private.err('conflict');
 when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow or invalid_datetime_format or check_violation or not_null_violation or array_subscript_error then
 return private.err('validation_error');
end $$;

create or replace function public.archive_task_definition(p_family_id uuid,p_task_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 select id into target from public.tasks where id=p_task_id and family_id=p_family_id and not group_only for update;
 if target is null then return private.err('forbidden'); end if;
 -- A reused definition cannot be archived while an active group explicitly uses it.
 if exists(select 1 from public.task_group_items i join public.task_groups g on g.id=i.group_id where i.task_id=target and i.archived_at is null and g.archived_at is null) then return private.err('conflict'); end if;
 update public.tasks set archived_at=coalesce(archived_at,clock_timestamp()) where id=target;
 update public.task_assignments set archived_at=coalesce(archived_at,clock_timestamp()) where task_id=target;
 perform private.enforce_family_task_overlaps(p_family_id,private.active_profile(),false);
 select horizon_days into horizon from private.task_generation_policy;
 perform private.reconcile_task(target,horizon);
 return private.ok(null);
 exception when sqlstate 'P0910' then return private.err('conflict');
end $$;

create or replace function public.refresh_task_occurrences(p_family_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid; horizon integer; generated integer:=0; family_today date;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 perform private.enforce_family_task_overlaps(p_family_id,private.active_profile(),false);
 select horizon_days into horizon from private.task_generation_policy;
 select (clock_timestamp() at time zone timezone)::date into family_today from public.families where id=p_family_id;
 for target in select id from public.tasks where family_id=p_family_id and not group_only and archived_at is null order by id loop
 generated:=generated+private.reconcile_task(target,horizon,family_today);
 end loop;
 for target in select id from public.task_groups where family_id=p_family_id and archived_at is null order by id loop
   generated:=generated+private.reconcile_task_group(target,horizon,family_today);
 end loop;
 return private.ok(to_jsonb(generated));
 exception when sqlstate 'P0910' then return private.err('conflict');
end $$;

create or replace function private.calendar_occurrences(p_child_id uuid,p_start date,p_end date) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'scheduledDate',o.scheduled_date,'scheduledTime',case when o.scheduled_time is null then null else substring(o.scheduled_time::text from 1 for 5) end,
    'dayPeriod',o.day_period,'title',o.title,'category',o.category,'iconKey',o.icon_key,'status',o.status)
    order by o.scheduled_date,o.scheduled_time nulls last,
      case o.day_period when 'morning' then 0 when 'afternoon' then 1 when 'evening' then 2 else 3 end,coalesce(o.group_occurrence_id,o.id),o.position nulls last,o.id),'[]'::jsonb)
    from public.task_occurrences o
    where o.child_profile_id=p_child_id and o.scheduled_date between p_start and p_end
$$;
