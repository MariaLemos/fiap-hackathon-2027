-- Forward-only B06 contract correction: reject non-text descriptions and noninteger/non-number weekdays.
-- Preserve existing function privilege, family lock, actor and reconciliation behavior.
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
