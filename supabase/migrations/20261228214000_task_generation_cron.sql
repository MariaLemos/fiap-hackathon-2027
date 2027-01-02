-- S1-04: prospective daily local-date materialization, invoked hourly by an
-- explicitly activated private pg_cron job. This migration never installs
-- extensions, registers jobs or writes points/authorizations.
create table private.task_generation_schedule (
  family_id uuid primary key references public.families(id) on delete cascade,
  last_attempt_at timestamptz not null,
  last_successful_local_date date,
  last_result text not null check(last_result in ('success','overlap_conflict','busy','failed')),
  last_generated integer not null default 0 check(last_generated>=0)
);
alter table private.task_generation_schedule enable row level security;
revoke all on private.task_generation_schedule from public,anon,authenticated,supabase_auth_admin,service_role;

-- Guardian writes authorizations; the scheduler only consumes committed
-- coverage. Do not impersonate a guardian, shrink/retire an authorization,
-- or create a new one. Caller must hold the family row lock.
create function private.task_generation_overlap_covered(p_family_id uuid,p_today date) returns boolean
language sql stable security definer set search_path='' as $$
 select not exists(
   select 1 from private.family_task_overlaps(p_family_id,p_today) w
   where not exists(
     select 1 from private.task_overlap_authorizations a
     where a.family_id=p_family_id and a.group_id=w.group_id
       and a.task_id=w.task_id and a.child_profile_id=w.child_profile_id
       and a.retired_at is null and w.first_date>=a.first_date
       and (a.last_date is null or (w.last_date is not null and w.last_date<=a.last_date))
       and w.weekdays<@a.weekdays))
$$;

-- Private clock-parameterized implementation supports deterministic local
-- tests; only the no-argument current-clock wrapper is the scheduled entry.
-- Every invocation selects at most 20 due active families, oldest attempt
-- first. Busy family rows stay due; failed families rotate to the back and
-- become eligible again after 55 minutes (the next hourly run).
create function private.run_task_generation_at(p_now timestamptz,p_limit integer) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare candidate record; target uuid; today date; prior private.task_generation_schedule%rowtype;
  generated integer; total_generated integer:=0; processed integer:=0;
  succeeded integer:=0; conflicts integer:=0; busy integer:=0; failed integer:=0;
  result text; horizon integer;
begin
  if p_now is null or p_limit is null or p_limit not between 1 and 20 then
    raise exception 'invalid task generation input';
  end if;
  select horizon_days into strict horizon from private.task_generation_policy where singleton;
  if horizon<>30 then raise exception 'task generation policy mismatch'; end if;
  for candidate in
    select f.id,f.timezone
    from public.families f
      left join private.task_generation_schedule s on s.family_id=f.id
    where f.archived_at is null
      and (s.last_successful_local_date is distinct from (p_now at time zone f.timezone)::date)
      and (s.last_attempt_at is null or s.last_attempt_at<=p_now-interval '55 minutes')
      and (exists(select 1 from public.tasks t where t.family_id=f.id and not t.group_only and t.archived_at is null)
        or exists(select 1 from public.task_groups g where g.family_id=f.id and g.archived_at is null))
    order by s.last_attempt_at asc nulls first,f.id
    limit p_limit
    for no key update of f skip locked
  loop
    -- This is the same family-first lock used by guardian mutation and
    -- child execution. Recheck state after lock against a fresh snapshot.
    today:=(p_now at time zone candidate.timezone)::date;
    select * into prior from private.task_generation_schedule where family_id=candidate.id;
    if found and (prior.last_successful_local_date=today or prior.last_attempt_at>p_now-interval '55 minutes') then
      continue;
    end if;
    processed:=processed+1;
    generated:=0;
    result:='success';
    -- One failed family subtransaction rolls back all its generated rows
    -- without discarding successful families or mutating authorization.
    begin
      if not private.task_generation_overlap_covered(candidate.id,today) then
        result:='overlap_conflict';
      else
        for target in select id from public.tasks where family_id=candidate.id and not group_only and archived_at is null order by id loop
          generated:=generated+private.reconcile_task(target,horizon,today);
        end loop;
        for target in select id from public.task_groups where family_id=candidate.id and archived_at is null order by id loop
          generated:=generated+private.reconcile_task_group(target,horizon,today);
        end loop;
      end if;
    exception
      when lock_not_available then result:='busy'; generated:=0;
      when others then result:='failed'; generated:=0;
    end;
    -- No identifying information or raw SQL errors leave the private table.
    insert into private.task_generation_schedule(family_id,last_attempt_at,last_successful_local_date,last_result,last_generated)
      values(candidate.id,p_now,case when result='success' then today else null end,result,generated)
    on conflict(family_id) do update set last_attempt_at=excluded.last_attempt_at,
      last_successful_local_date=coalesce(excluded.last_successful_local_date,private.task_generation_schedule.last_successful_local_date),
      last_result=excluded.last_result,last_generated=excluded.last_generated;
    if result='success' then succeeded:=succeeded+1; total_generated:=total_generated+generated;
    elsif result='overlap_conflict' then conflicts:=conflicts+1;
    elsif result='busy' then busy:=busy+1;
    else failed:=failed+1; end if;
  end loop;
  return jsonb_build_object('processed',processed,'succeeded',succeeded,'overlapConflicts',conflicts,
    'busy',busy,'failed',failed,'generated',total_generated);
end $$;

create function private.run_task_generation() returns jsonb
language sql security definer set search_path='' as $$
 select private.run_task_generation_at(clock_timestamp(),20)
$$;
revoke execute on function private.task_generation_overlap_covered(uuid,date),
  private.run_task_generation_at(timestamptz,integer),private.run_task_generation()
  from public,anon,authenticated,supabase_auth_admin,service_role;
