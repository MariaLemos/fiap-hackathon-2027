-- Match ECMAScript String.trim() exactly (including BOM/TAB), rather than
-- PostgreSQL btrim(text), which strips only ASCII space.
create function private.profile_name_trim(p_name text) returns text
language sql immutable strict set search_path='' as $$
 select btrim(p_name,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
create function private.profile_name_for_display(p_name text,p_kind text) returns text
language sql immutable set search_path='' as $$
 select coalesce(nullif(private.profile_name_trim(p_name),''),case when p_kind='child' then 'Criança sem nome' else 'Responsável sem nome' end)
$$;
-- Keep historical rows and raw names unchanged. New INSERTs and name edits
-- must contain a visible name; unrelated legacy-row updates remain possible.
create function private.require_profile_name() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.display_name is null or length(private.profile_name_trim(new.display_name)) not between 1 and 100 then
  raise exception 'profile display name' using errcode='23514';
 end if;
 return new;
end $$;
create trigger profiles_visible_display_name before insert or update of display_name on public.profiles
 for each row execute function private.require_profile_name();
revoke execute on function private.profile_name_trim(text),private.profile_name_for_display(text,text),private.require_profile_name() from public,anon,authenticated;

create or replace function public.create_family(p_name text,p_guardian_name text,p_timezone text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare family_id uuid; profile_id uuid;
begin
  if private.identity_kind() is distinct from 'guardian' then return private.err('unauthorized'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  if exists(select 1 from private.profile_access a where a.auth_user_id=auth.uid()) then return private.err('conflict'); end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 100 or
    p_guardian_name is null or length(private.profile_name_trim(p_guardian_name)) not between 1 and 100 or
    p_timezone is null or length(p_timezone)>64 or not exists(select 1 from pg_timezone_names where name=p_timezone)
    then return private.err('validation_error'); end if;
  insert into public.families(name,timezone) values(btrim(p_name),p_timezone) returning id into family_id;
  insert into public.profiles(kind,display_name) values('guardian',private.profile_name_trim(p_guardian_name)) returning id into profile_id;
  insert into public.family_memberships(family_id,guardian_profile_id) values(family_id,profile_id);
  insert into private.profile_access(auth_user_id,profile_id,access_kind) values(auth.uid(),profile_id,'guardian_account');
  return public.access_context();
end $$;

create or replace function public.create_child(p_family_id uuid,p_display_name text,p_avatar_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare child_id uuid;
begin
  if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
  if p_display_name is null or length(private.profile_name_trim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
  if p_avatar_key is not null and p_avatar_key not in ('star','heart','book','sports','sleep','cat','butterfly','crown') then
    return private.err('validation_error');
  end if;
  insert into public.profiles(kind,display_name,child_family_id,avatar_key)
    values('child',private.profile_name_trim(p_display_name),p_family_id,p_avatar_key) returning id into child_id;
  -- B10 wallet/default migrations must initialize existing children and extend this transaction.
  return private.ok(private.child_summary(child_id));
end $$;

create or replace function public.accept_guardian_invitation(p_token text,p_display_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target private.family_invitations%rowtype; actor uuid; email_value text; membership uuid; issuer_ok boolean;
begin
  if private.identity_kind() is distinct from 'guardian' then return private.err('unauthorized'); end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return private.err('invalid_code'); end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  select lower(btrim(email)) into email_value from auth.users where id=auth.uid() and email_confirmed_at is not null and not is_anonymous and deleted_at is null;
  select * into target from private.family_invitations where token_verifier=private.invitation_verifier(p_token);
  if target.id is null or target.email_normalized is distinct from email_value then return private.err('invalid_code'); end if;
  perform 1 from public.families where id=target.family_id and archived_at is null for no key update;
  if not found then return private.err('invalid_code'); end if;
  select * into target from private.family_invitations where token_verifier=private.invitation_verifier(p_token) for update;
  -- The verified recipient may have changed while waiting for the family lock.
  select lower(btrim(email)) into email_value from auth.users where id=auth.uid() and email_confirmed_at is not null and not is_anonymous and deleted_at is null;
  select private.invitation_guardian_active(target.family_id,target.invited_by) into issuer_ok;
  if target.id is null or target.email_normalized is distinct from email_value or target.accepted_at is not null or target.revoked_at is not null
    or target.expires_at<=clock_timestamp() or not issuer_ok
    then return private.err('invalid_code'); end if;
  actor:=private.active_profile();
  if actor is null then
    if exists(select 1 from private.profile_access where auth_user_id=auth.uid()) then return private.err('invalid_state'); end if;
    if p_display_name is null or length(private.profile_name_trim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
    insert into public.profiles(kind,display_name) values('guardian',private.profile_name_trim(p_display_name)) returning id into actor;
    insert into private.profile_access(auth_user_id,profile_id,access_kind) values(auth.uid(),actor,'guardian_account');
  end if;
  insert into public.family_memberships(family_id,guardian_profile_id) values(target.family_id,actor)
    on conflict(family_id,guardian_profile_id) do update set revoked_at=null returning id into membership;
  update private.family_invitations set accepted_at=clock_timestamp(),accepted_by=actor where id=target.id;
  insert into private.family_invitation_audit(family_id,actor_profile_id,invitation_id,membership_id,action)
    values(target.family_id,actor,target.id,membership,'accepted');
  return public.access_context();
end $$;

create or replace function private.confirmation_summary(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('actorName',private.profile_name_for_display(actor.display_name,actor.kind),'actorKind',actor.kind,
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

-- B10.2: each attempt has an immutable identity; a returned submission is
-- never edited. Keep executed steps and original start provenance on retries.
alter table public.task_occurrences add column attempt_id uuid not null default gen_random_uuid(),
 add column attempt_number integer not null default 1 check(attempt_number>=1);
create table public.task_attempt_submissions(
 id uuid primary key, occurrence_id uuid not null references public.task_occurrences(id),
 attempt_number integer not null check(attempt_number>=1),
 submitted_at timestamptz not null, submitted_by uuid not null references public.profiles(id),
 unique(occurrence_id,attempt_number), unique(occurrence_id,id)
);
alter table public.task_attempt_submissions enable row level security;
revoke all on public.task_attempt_submissions from public,anon,authenticated;
grant select on public.task_attempt_submissions to authenticated;
create policy task_attempt_submission_scope on public.task_attempt_submissions for select to authenticated using(
 exists(select 1 from public.task_occurrences o where o.id=occurrence_id and private.can_access_child(o.child_profile_id)));
insert into public.task_attempt_submissions(id,occurrence_id,attempt_number,submitted_at,submitted_by)
 select attempt_id,id,attempt_number,submitted_at,submitted_by from public.task_occurrences
 where submitted_at is not null and submitted_by is not null;
alter table public.task_approvals add column attempt_id uuid;
update public.task_approvals a set attempt_id=s.id from public.task_attempt_submissions s where a.occurrence_id=s.occurrence_id;
-- Legacy completion RPCs always recorded submission provenance; fail rather
-- than invent a historical submission if that invariant is broken.
alter table public.task_approvals alter column attempt_id set not null,
 add foreign key(occurrence_id,attempt_id)
 references public.task_attempt_submissions(occurrence_id,id);
alter table public.task_approvals add check(decision<>'return' or (feedback is not null and feedback=private.task_trim(feedback) and char_length(feedback) between 1 and 500));
create unique index task_return_once_per_attempt on public.task_approvals(attempt_id) where decision='return';
create function private.record_attempt_submission() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.submitted_at is not null and new.submitted_by is not null and
   (old.submitted_at is distinct from new.submitted_at or old.attempt_id is distinct from new.attempt_id) then
  insert into public.task_attempt_submissions(id,occurrence_id,attempt_number,submitted_at,submitted_by)
  values(new.attempt_id,new.id,new.attempt_number,new.submitted_at,new.submitted_by);
 end if;
 return new;
end $$;
create trigger record_attempt_submission after update on public.task_occurrences
 for each row execute function private.record_attempt_submission();
revoke execute on function private.record_attempt_submission() from public,anon,authenticated;
-- A null attempt identifier is reserved for legacy clients, first attempt only.
create function public.submit_my_task_attempt(p_occurrence_id uuid,p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guided_task(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if p_attempt_id is distinct from o.attempt_id and not (p_attempt_id is null and o.attempt_number=1) then return private.err('conflict'); end if;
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
create function public.approve_task_attempt(p_occurrence_id uuid,p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guardian_occurrence(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if p_attempt_id is distinct from o.attempt_id and not (p_attempt_id is null and o.attempt_number=1) then return private.err('conflict'); end if;
 if o.status='completed' and exists(select 1 from public.task_approvals where occurrence_id=o.id and decision='approve') then
  return private.ok(private.guided_task_snapshot(o.id));
 end if;
 if o.status<>'awaiting_approval' or o.confirmation_mode<>'guardian' or o.submitted_at is null or o.submitted_by is null
  or exists(select 1 from public.task_occurrence_steps where occurrence_id=o.id and done_at is null) then return private.err('invalid_state'); end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 update public.task_occurrences set status='completed',confirmed_at=ts,confirmed_by=actor,updated_at=ts where id=o.id;
 insert into public.task_approvals(occurrence_id,guardian_profile_id,decision,created_at,attempt_id) values(o.id,actor,'approve',ts,o.attempt_id);
 perform private.credit_completed_occurrence(o.id);
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
create function public.complete_for_child_attempt(p_occurrence_id uuid,p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz;
begin
 if not private.lock_guardian_occurrence(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if p_attempt_id is distinct from o.attempt_id and not (p_attempt_id is null and o.attempt_number=1) then return private.err('conflict'); end if;
 if o.status='completed' and exists(select 1 from public.task_approvals where occurrence_id=o.id and decision='approve') then
  return private.ok(private.guided_task_snapshot(o.id));
 end if;
 if o.status not in ('pending','in_progress') then return private.err('invalid_state'); end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 update public.task_occurrence_steps set done_at=ts,done_by=actor where occurrence_id=o.id and done_at is null;
 update public.task_occurrences set status='completed',started_at=coalesce(started_at,ts),started_by=coalesce(started_by,actor),
  submitted_at=coalesce(submitted_at,ts),submitted_by=coalesce(submitted_by,actor),confirmed_at=ts,confirmed_by=actor,updated_at=ts where id=o.id;
 insert into public.task_approvals(occurrence_id,guardian_profile_id,decision,created_at,attempt_id) values(o.id,actor,'approve',ts,o.attempt_id);
 perform private.credit_completed_occurrence(o.id);
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
create function public.return_task_attempt(p_occurrence_id uuid,p_attempt_id uuid,p_feedback text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype; actor uuid; ts timestamptz; feedback_text text;
begin
 if not private.lock_guardian_occurrence(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if p_attempt_id is null or p_attempt_id is distinct from o.attempt_id then return private.err('conflict'); end if;
 feedback_text:=private.task_trim(p_feedback);
 if feedback_text is null or char_length(feedback_text) not between 1 and 500 then return private.err('validation_error'); end if;
 if o.status='returned' and exists(select 1 from public.task_approvals a where a.attempt_id=o.attempt_id and a.decision='return' and a.feedback=feedback_text) then
  return private.ok(private.guided_task_snapshot(o.id));
 end if;
 if o.status<>'awaiting_approval' or o.confirmation_mode<>'guardian' or o.submitted_at is null or o.submitted_by is null then
  return private.err('invalid_state');
 end if;
 actor:=private.active_profile(); ts:=clock_timestamp();
 insert into public.task_approvals(occurrence_id,guardian_profile_id,decision,feedback,created_at,attempt_id)
 values(o.id,actor,'return',feedback_text,ts,o.attempt_id);
 update public.task_occurrences set status='returned',updated_at=ts where id=o.id;
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
create function public.resume_my_task_attempt(p_occurrence_id uuid,p_attempt_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.task_occurrences%rowtype;
begin
 if not private.lock_guided_task(p_occurrence_id) then return private.err('forbidden'); end if;
 select * into strict o from public.task_occurrences where id=p_occurrence_id;
 if p_attempt_id is null or p_attempt_id is distinct from o.attempt_id then return private.err('conflict'); end if;
 if o.status<>'returned' or not exists(select 1 from public.task_approvals where attempt_id=o.attempt_id and decision='return') then
  return private.err('invalid_state');
 end if;
 update public.task_occurrences set status='in_progress',attempt_id=gen_random_uuid(),attempt_number=attempt_number+1,
 submitted_at=null,submitted_by=null,updated_at=clock_timestamp() where id=o.id;
 return private.ok(private.guided_task_snapshot(o.id));
end $$;
-- Backwards compatibility without allowing stale legacy actions on new attempts.
create or replace function public.submit_my_task(p_occurrence_id uuid) returns jsonb
language sql security definer set search_path='' as $$
 select public.submit_my_task_attempt(p_occurrence_id,null)
$$;
create or replace function public.approve_task(p_occurrence_id uuid) returns jsonb
language sql security definer set search_path='' as $$
 select public.approve_task_attempt(p_occurrence_id,null)
$$;
create or replace function public.complete_for_child(p_occurrence_id uuid) returns jsonb
language sql security definer set search_path='' as $$
 select public.complete_for_child_attempt(p_occurrence_id,null)
$$;
revoke execute on function public.submit_my_task_attempt(uuid,uuid),public.approve_task_attempt(uuid,uuid),
 public.complete_for_child_attempt(uuid,uuid),public.return_task_attempt(uuid,uuid,text),public.resume_my_task_attempt(uuid,uuid)
 from public,anon,authenticated;
grant execute on function public.submit_my_task_attempt(uuid,uuid),public.approve_task_attempt(uuid,uuid),
 public.complete_for_child_attempt(uuid,uuid),public.return_task_attempt(uuid,uuid,text),public.resume_my_task_attempt(uuid,uuid) to authenticated;
-- Scoped projections preserve feedback actor/date for all authorized readers.
create function private.latest_return_summary(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('feedback',a.feedback,'actorName',private.profile_name_for_display(p.display_name,p.kind),'returnedAt',a.created_at)
 from public.task_approvals a join public.profiles p on p.id=a.guardian_profile_id
 join public.task_attempt_submissions s on s.id=a.attempt_id
 where a.occurrence_id=p_occurrence_id and a.decision='return'
 order by s.attempt_number desc limit 1
$$;
revoke execute on function private.latest_return_summary(uuid) from public,anon,authenticated;
create or replace function private.calendar_occurrences(p_child_id uuid,p_start date,p_end date) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',o.id,'scheduledDate',o.scheduled_date,'scheduledTime',case when o.scheduled_time is null then null else substring(o.scheduled_time::text from 1 for 5) end,
    'dayPeriod',o.day_period,'title',o.title,'category',o.category,'iconKey',o.icon_key,'status',o.status,'attemptId',o.attempt_id,'attemptNumber',o.attempt_number)||jsonb_strip_nulls(jsonb_build_object('confirmation',private.confirmation_summary(o.id),'latestReturn',private.latest_return_summary(o.id)))
    order by o.scheduled_date,o.scheduled_time nulls last,
      case o.day_period when 'morning' then 0 when 'afternoon' then 1 when 'evening' then 2 else 3 end,coalesce(o.group_occurrence_id,o.id),o.position nulls last,o.id),'[]'::jsonb)
    from public.task_occurrences o
    where o.child_profile_id=p_child_id and o.scheduled_date between p_start and p_end
$$;

create or replace function private.guided_task_snapshot(p_occurrence_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'title',o.title,'description',o.description,
   'category',o.category,'iconKey',o.icon_key,'status',o.status,'attemptId',o.attempt_id,'attemptNumber',o.attempt_number,'durationMinutes',o.duration_minutes,
   'steps',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'instruction',s.instruction,
     'position',s.position,'durationMinutes',s.duration_minutes,'done',s.done_at is not null) order by s.position)
     from public.task_occurrence_steps s where s.occurrence_id=o.id),'[]'::jsonb))
   ||jsonb_strip_nulls(jsonb_build_object('confirmation',private.confirmation_summary(o.id),'latestReturn',private.latest_return_summary(o.id)))
 from public.task_occurrences o where o.id=p_occurrence_id
$$;


-- A returned prior-day occurrence is still actionable. Expose only this
-- explicit retry lifecycle to the authenticated child, separately from today.
-- No schedule/occurrence is moved, regenerated or completed by this read.
create function private.past_retry_occurrences(p_child_id uuid,p_today date) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',o.id,'scheduledDate',o.scheduled_date,'scheduledTime',case when o.scheduled_time is null then null else substring(o.scheduled_time::text from 1 for 5) end,
   'dayPeriod',o.day_period,'title',o.title,'category',o.category,'iconKey',o.icon_key,'status',o.status,
   'attemptId',o.attempt_id,'attemptNumber',o.attempt_number,'latestReturn',feedback.summary)
   order by o.scheduled_date,o.scheduled_time nulls last,
     case o.day_period when 'morning' then 0 when 'afternoon' then 1 when 'evening' then 2 else 3 end,
     coalesce(o.group_occurrence_id,o.id),o.position nulls last,o.id),'[]'::jsonb)
 from public.task_occurrences o
 cross join lateral (select private.latest_return_summary(o.id) as summary) feedback
 where o.child_profile_id=p_child_id and o.scheduled_date<p_today
   and (o.status='returned' or (o.status='in_progress' and o.attempt_number>1))
   and feedback.summary is not null
$$;
revoke execute on function private.past_retry_occurrences(uuid,date) from public,anon,authenticated;

create or replace function public.get_my_day() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare child_id uuid; tz text; today date;
begin
 if private.identity_kind() is distinct from 'child' then return private.err('forbidden'); end if;
 child_id:=private.active_profile();
 select f.timezone into tz from public.profiles p join public.families f on f.id=p.child_family_id
   where p.id=child_id and p.kind='child' and p.archived_at is null and f.archived_at is null;
 if tz is null then return private.err('forbidden'); end if;
 select b.local_date into today from private.task_calendar_bounds(statement_timestamp(),tz) b;
 return private.ok(jsonb_build_object('localDate',today,'timezone',tz,
   'occurrences',private.calendar_occurrences(child_id,today,today),
   'pastRetries',private.past_retry_occurrences(child_id,today)));
end $$;
