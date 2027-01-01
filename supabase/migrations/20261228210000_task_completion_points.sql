-- B10: wallet projection and immutable completion credits, no B11 debit yet.
create table public.points_wallets(
 child_profile_id uuid primary key references public.profiles(id),
 balance bigint not null default 0 check(balance>=0),
 updated_at timestamptz not null default now()
);
create table public.points_history_entries(
 id uuid primary key default gen_random_uuid(),
 child_profile_id uuid not null references public.points_wallets(child_profile_id),
 amount bigint not null check(amount>0),
 task_occurrence_id uuid not null unique references public.task_occurrences(id),
 actor_profile_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create index points_history_child_date on public.points_history_entries(child_profile_id,created_at desc,id);
create table public.task_approvals(
 id uuid primary key default gen_random_uuid(),
 occurrence_id uuid not null references public.task_occurrences(id),
 guardian_profile_id uuid not null references public.profiles(id),
 decision text not null check(decision in('approve','return')),
 feedback text,
 created_at timestamptz not null default now()
);
create unique index task_approval_once on public.task_approvals(occurrence_id) where decision='approve';
create index task_approval_occurrence_date on public.task_approvals(occurrence_id,created_at,id);
alter table public.points_wallets enable row level security;
alter table public.points_history_entries enable row level security;
alter table public.task_approvals enable row level security;
revoke all on public.points_wallets,public.points_history_entries,public.task_approvals from public,anon,authenticated;
grant select on public.points_wallets,public.points_history_entries,public.task_approvals to authenticated;
create policy points_wallet_scope on public.points_wallets for select to authenticated using(private.can_access_child(child_profile_id));
create policy points_history_scope on public.points_history_entries for select to authenticated using(private.can_access_child(child_profile_id));
create policy task_approval_scope on public.task_approvals for select to authenticated using(exists(select 1 from public.task_occurrences o where o.id=occurrence_id and private.can_access_child(o.child_profile_id)));
-- No retroactive credit for unknown history. B10 is first completion implementation.
insert into public.points_wallets(child_profile_id) select id from public.profiles where kind='child';
create function private.initialize_child_wallet() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.kind='child' then insert into public.points_wallets(child_profile_id) values(new.id); end if;
 return new;
end $$;
create trigger initialize_child_wallet after insert on public.profiles for each row execute function private.initialize_child_wallet();
revoke execute on function private.initialize_child_wallet() from public,anon,authenticated;
-- Live guardian scope is resolved then revalidated after waiting for the same
-- family lock used by pairing, revocation, schedule edits and child execution.
create function private.lock_guardian_occurrence(p_occurrence_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare fam uuid; kid uuid;
begin
 select t.family_id,o.child_profile_id into fam,kid from public.task_occurrences o
 join public.tasks t on t.id=o.task_id join public.profiles p on p.id=o.child_profile_id and p.child_family_id=t.family_id
 where o.id=p_occurrence_id and p.kind='child' and p.archived_at is null;
 if fam is null or not private.lock_guardian_family(fam) then return false; end if;
 perform 1 from public.task_occurrences o join public.profiles p on p.id=o.child_profile_id
 where o.id=p_occurrence_id and o.child_profile_id=kid and p.child_family_id=fam and p.archived_at is null for update of o;
 return found and coalesce(private.is_active_guardian(fam),false);
end $$;
-- Must follow family/occurrence locks. Credit is derived only from the frozen
-- occurrence, never from request values. Unique occurrence is second defense.
create function private.credit_completed_occurrence(p_occurrence_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype;
begin
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if o.status<>'completed' or o.confirmed_at is null or o.confirmed_by is null then
  raise exception 'completion invariant' using errcode='23514';
 end if;
 if o.points=0 then return; end if;
 perform 1 from public.points_wallets where child_profile_id=o.child_profile_id for update;
 if not found then raise exception 'wallet invariant' using errcode='23514'; end if;
 insert into public.points_history_entries(child_profile_id,amount,task_occurrence_id,actor_profile_id,created_at)
 values(o.child_profile_id,o.points,o.id,o.confirmed_by,o.confirmed_at);
 update public.points_wallets set balance=balance+o.points,updated_at=o.confirmed_at where child_profile_id=o.child_profile_id;
end $$;
create function public.submit_my_task(p_occurrence_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guided_task(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if o.status in ('awaiting_approval','completed') then return private.ok(private.guided_task_snapshot(o.id)); end if;
 if o.status<>'in_progress' or exists(select 1 from public.task_occurrence_steps where occurrence_id=o.id and done_at is null) then
  return private.err('invalid_state');
 end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 if o.confirmation_mode='self' then
  update public.task_occurrences set status='completed',submitted_at=ts,submitted_by=actor,
   confirmed_at=ts,confirmed_by=actor,updated_at=ts where id=o.id;
  perform private.credit_completed_occurrence(o.id);
 else
  update public.task_occurrences set status='awaiting_approval',submitted_at=ts,submitted_by=actor,updated_at=ts where id=o.id;
 end if;
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
create function public.approve_task(p_occurrence_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guardian_occurrence(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if o.status='completed' and exists(select 1 from public.task_approvals where occurrence_id=o.id and decision='approve') then
  return private.ok(private.guided_task_snapshot(o.id));
 end if;
 if o.status<>'awaiting_approval' or o.confirmation_mode<>'guardian' or o.submitted_at is null or o.submitted_by is null
  or exists(select 1 from public.task_occurrence_steps where occurrence_id=o.id and done_at is null) then return private.err('invalid_state'); end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 update public.task_occurrences set status='completed',confirmed_at=ts,confirmed_by=actor,updated_at=ts where id=o.id;
 insert into public.task_approvals(occurrence_id,guardian_profile_id,decision,created_at) values(o.id,actor,'approve',ts);
 perform private.credit_completed_occurrence(o.id);
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
create function public.complete_for_child(p_occurrence_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guardian_occurrence(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if o.status='completed' and exists(select 1 from public.task_approvals where occurrence_id=o.id and decision='approve') then
  return private.ok(private.guided_task_snapshot(o.id));
 end if;
 if o.status not in ('pending','in_progress','returned') then return private.err('invalid_state'); end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 update public.task_occurrence_steps set done_at=ts,done_by=actor where occurrence_id=o.id and done_at is null;
 update public.task_occurrences set status='completed',started_at=coalesce(started_at,ts),started_by=coalesce(started_by,actor),
  submitted_at=coalesce(submitted_at,ts),submitted_by=coalesce(submitted_by,actor),confirmed_at=ts,confirmed_by=actor,updated_at=ts where id=o.id;
 insert into public.task_approvals(occurrence_id,guardian_profile_id,decision,created_at) values(o.id,actor,'approve',ts);
 perform private.credit_completed_occurrence(o.id);
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
-- Individual scoped wallet read. No caller-supplied identity for child; if
-- supplied child differs, the scope predicate returns the same denial.
-- bigint uses decimal string on wire to avoid loss of precision in JS.
create function public.get_points_wallet(p_child_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare kid uuid; amount bigint;
begin
 kid:=coalesce(p_child_id,private.active_profile());
 if kid is null or not private.can_access_child(kid) then return private.err('forbidden'); end if;
 select balance into amount from public.points_wallets where child_profile_id=kid;
 if not found then return private.err('invalid_state'); end if;
 return private.ok(jsonb_build_object('childId',kid,'balance',amount::text));
end $$;
revoke execute on function private.lock_guardian_occurrence(uuid),private.credit_completed_occurrence(uuid) from public,anon,authenticated;
revoke execute on function public.submit_my_task(uuid),public.approve_task(uuid),public.complete_for_child(uuid),public.get_points_wallet(uuid) from public,anon,authenticated;
grant execute on function public.submit_my_task(uuid),public.approve_task(uuid),public.complete_for_child(uuid),public.get_points_wallet(uuid) to authenticated;

-- Keyset history read, scoped to an authorized child. Page size bounded.
create function public.get_points_history(p_child_id uuid default null,p_limit integer default 50,
 p_before_created_at timestamptz default null,p_before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare kid uuid; entries jsonb;
begin
 kid:=coalesce(p_child_id,private.active_profile());
 if kid is null or not private.can_access_child(kid) then return private.err('forbidden'); end if;
 if p_limit is null or p_limit not between 1 and 100 or (p_before_created_at is null)<>(p_before_id is null) then
  return private.err('validation_error');
 end if;
 select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) into entries
 from (select h.created_at,h.id,jsonb_build_object('id',h.id,'amount',h.amount::text,
  'occurrenceId',h.task_occurrence_id,'actorId',h.actor_profile_id,'createdAt',h.created_at,'title',o.title) row_data
  from public.points_history_entries h join public.task_occurrences o on o.id=h.task_occurrence_id
  where h.child_profile_id=kid and (p_before_created_at is null or (h.created_at,h.id)<(p_before_created_at,p_before_id))
  order by h.created_at desc,h.id desc limit p_limit) page;
 return private.ok(jsonb_build_object('childId',kid,'entries',entries));
end $$;
revoke execute on function public.get_points_history(uuid,integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.get_points_history(uuid,integer,timestamptz,uuid) to authenticated;
