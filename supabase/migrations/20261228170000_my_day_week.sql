-- B07 read-only daily/weekly snapshot views. No generation, execution or points.
-- Dates originate from the authenticated family timezone, not the client clock.
create function private.task_calendar_bounds(p_instant timestamptz,p_timezone text)
returns table(local_date date,week_start date,week_end date)
language sql stable strict set search_path='' as $$
  with local_day as (select (p_instant at time zone p_timezone)::date as d)
  select d,d-(extract(isodow from d)::int-1),d+(7-extract(isodow from d)::int) from local_day
$$;
revoke execute on function private.task_calendar_bounds(timestamptz,text) from public,anon,authenticated;

-- Only snapshot fields required for this screen; no assignment/actor or other profile metadata.
create function private.calendar_occurrences(p_child_id uuid,p_start date,p_end date) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'scheduledDate',o.scheduled_date,'scheduledTime',case when o.scheduled_time is null then null else substring(o.scheduled_time::text from 1 for 5) end,
    'dayPeriod',o.day_period,'title',o.title,'category',o.category,'iconKey',o.icon_key,'status',o.status)
    order by o.scheduled_date,o.scheduled_time nulls last,
      case o.day_period when 'morning' then 0 when 'afternoon' then 1 when 'evening' then 2 else 3 end,o.id),'[]'::jsonb)
    from public.task_occurrences o
    where o.child_profile_id=p_child_id and o.scheduled_date between p_start and p_end
$$;
revoke execute on function private.calendar_occurrences(uuid,date,date) from public,anon,authenticated;

create function public.get_my_day() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare child_id uuid; tz text; today date;
begin
  if private.identity_kind() is distinct from 'child' then return private.err('forbidden'); end if;
  child_id:=private.active_profile();
  select f.timezone into tz from public.profiles p join public.families f on f.id=p.child_family_id
    where p.id=child_id and p.kind='child' and p.archived_at is null and f.archived_at is null;
  if tz is null then return private.err('forbidden'); end if;
  select b.local_date into today from private.task_calendar_bounds(statement_timestamp(),tz) b;
  return private.ok(jsonb_build_object('localDate',today,'timezone',tz,'occurrences',private.calendar_occurrences(child_id,today,today)));
end $$;

create function public.get_child_week(p_family_id uuid,p_child_id uuid,p_week_start date default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare tz text; today date; monday date; sunday date;
begin
  if not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
  select f.timezone into tz from public.families f join public.profiles p on p.child_family_id=f.id
    where f.id=p_family_id and f.archived_at is null and p.id=p_child_id and p.kind='child' and p.archived_at is null;
  if tz is null then return private.err('forbidden'); end if;
  select b.local_date,b.week_start,b.week_end into today,monday,sunday
    from private.task_calendar_bounds(statement_timestamp(),tz) b;
  if p_week_start is not null then
    -- Preserve explicit ISO Monday and client DTO's four-digit ISO date range.
    if not isfinite(p_week_start) or p_week_start<date '0001-01-01' or p_week_start>date '9999-12-25'
       or extract(isodow from p_week_start)<>1 then return private.err('validation_error'); end if;
    monday:=p_week_start; sunday:=monday+6;
  end if;
  return private.ok(jsonb_build_object('localDate',today,'weekStart',monday,'weekEnd',sunday,'timezone',tz,
    'occurrences',private.calendar_occurrences(p_child_id,monday,sunday)));
end $$;

revoke execute on function public.get_my_day(),public.get_child_week(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.get_my_day(),public.get_child_week(uuid,uuid,date) to authenticated;
