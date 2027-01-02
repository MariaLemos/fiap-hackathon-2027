-- B14 provisional local candidate; finalize migration ordering only after parent lineage.
-- Agenda events are separate from tasks/points and use family-local date/time.
create table public.school_events (
 id uuid primary key,
 family_id uuid not null references public.families(id),
 created_by uuid not null,
 creator_kind text not null check(creator_kind in ('guardian','child')),
 foreign key(created_by,creator_kind) references public.profiles(id,kind),
 title text not null check(length(private.profile_name_trim(title)) between 1 and 120 and title=private.profile_name_trim(title)),
 event_type text not null check(event_type in ('exam','assignment','presentation','trip','other')),
 description text check(description is null or (length(description) between 1 and 1000 and description=private.profile_name_trim(description))),
 event_date date not null check(event_date between date '0001-01-01' and date '9999-12-31'),
 event_time time check(event_time is null or (event_time < time '24:00' and extract(second from event_time)=0)),
 version bigint not null default 1 check(version>0),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 cancelled_at timestamptz,
 check(updated_at>=created_at and (cancelled_at is null or cancelled_at=updated_at))
);
create table public.school_event_participants (
 school_event_id uuid not null references public.school_events(id),
 child_profile_id uuid not null,
 child_kind text generated always as ('child'::text) stored,
 foreign key(child_profile_id,child_kind) references public.profiles(id,kind),
 primary key(school_event_id,child_profile_id)
);
create index school_events_family_date on public.school_events(family_id,event_date,id) where cancelled_at is null;
create index school_event_participants_child on public.school_event_participants(child_profile_id,school_event_id);
alter table public.school_events enable row level security;
alter table public.school_event_participants enable row level security;
revoke all on public.school_events,public.school_event_participants from public,anon,authenticated;

-- Preserve provenance even on privileged writes. Participant consistency is
-- checked at end of transaction, allowing atomic replacement of a complete set.
create function private.guard_school_event_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'immutable school event' using errcode='23514'; end if;
 if row(new.id,new.family_id,new.created_by,new.creator_kind,new.created_at)
    is distinct from row(old.id,old.family_id,old.created_by,old.creator_kind,old.created_at)
    or old.cancelled_at is not null or new.version<>old.version+1 or new.updated_at<old.updated_at
 then raise exception 'immutable school event provenance' using errcode='23514'; end if;
 return new;
end $$;
create trigger guard_school_event_update before update or delete on public.school_events
 for each row execute function private.guard_school_event_update();

create function private.guard_school_event_participant_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP<>'INSERT' and exists(select 1 from public.school_events where id=old.school_event_id and cancelled_at is not null)
 then raise exception 'cancelled school event participation is immutable' using errcode='23514'; end if;
 if TG_OP<>'DELETE' and exists(select 1 from public.school_events where id=new.school_event_id and cancelled_at is not null)
 then raise exception 'cancelled school event participation is immutable' using errcode='23514'; end if;
 if TG_OP='DELETE' then return old; end if;
 return new;
end $$;
create trigger guard_school_event_participant_change before insert or update or delete on public.school_event_participants
 for each row execute function private.guard_school_event_participant_change();

create function private.school_event_participants_valid(p_event_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.school_events e where e.id=p_event_id
  and exists(select 1 from public.school_event_participants s where s.school_event_id=e.id)
  and not exists(select 1 from public.school_event_participants s join public.profiles p on p.id=s.child_profile_id
     where s.school_event_id=e.id and p.child_family_id is distinct from e.family_id)
  and (e.creator_kind='guardian' or not exists(select 1 from public.school_event_participants s
     where s.school_event_id=e.id and s.child_profile_id<>e.created_by)))
$$;
create function private.check_school_event_participants() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_TABLE_NAME='school_events' then
  if not private.school_event_participants_valid(new.id) then raise exception 'invalid school event participants' using errcode='23514'; end if;
 else
  if TG_OP<>'DELETE' and not private.school_event_participants_valid(new.school_event_id) then
   raise exception 'invalid school event participants' using errcode='23514';
  end if;
  if TG_OP<>'INSERT' and not private.school_event_participants_valid(old.school_event_id) then
   raise exception 'invalid school event participants' using errcode='23514';
  end if;
 end if;
 return null;
end $$;
create constraint trigger school_event_requires_participants after insert or update on public.school_events
 deferrable initially deferred for each row execute function private.check_school_event_participants();
create constraint trigger school_event_participants_consistency after insert or update or delete on public.school_event_participants
 deferrable initially deferred for each row execute function private.check_school_event_participants();

create function private.school_event_scope(p_family_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(private.is_active_guardian(p_family_id),false) or exists(
  select 1 from public.profiles p join public.families f on f.id=p.child_family_id
  where p.id=private.active_profile() and p.kind='child' and p.archived_at is null
    and p.child_family_id=p_family_id and f.archived_at is null)
$$;
create function private.lock_school_family(p_family_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if not private.school_event_scope(p_family_id) then return false; end if;
 perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
 if not found then return false; end if;
 return private.school_event_scope(p_family_id);
end $$;
create function private.school_event_snapshot(p_event public.school_events,p_actor uuid,p_guardian boolean) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p_event.id,'familyId',p_event.family_id,'creatorId',p_event.created_by,
  'creatorKind',p_event.creator_kind,'title',p_event.title,'eventType',p_event.event_type,'description',p_event.description,
  'date',to_char(p_event.event_date,'YYYY-MM-DD'),'time',case when p_event.event_time is not null then substring(p_event.event_time::text,1,5) end,
  'participantIds',coalesce((select jsonb_agg(s.child_profile_id order by s.child_profile_id)
      from public.school_event_participants s join public.profiles p on p.id=s.child_profile_id
      where s.school_event_id=p_event.id and p.child_family_id=p_event.family_id and p.archived_at is null
       and (p_guardian or s.child_profile_id=p_actor)),'[]'::jsonb),
  'version',p_event.version::text,'createdAt',p_event.created_at,'updatedAt',p_event.updated_at,'cancelledAt',p_event.cancelled_at)
$$;

create function public.list_school_events(p_family_id uuid,p_child_id uuid,p_from date,p_to date,
 p_limit integer default 100,p_after_date date default null,p_after_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid; guardian boolean; kid uuid; items jsonb;
begin
 if not private.school_event_scope(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile(); guardian:=coalesce(private.is_active_guardian(p_family_id),false);
 kid:=case when guardian then p_child_id else actor end;
 if not guardian and p_child_id is not null and p_child_id<>actor then return private.err('forbidden'); end if;
 if kid is not null and not exists(select 1 from public.profiles p where p.id=kid and p.kind='child'
     and p.child_family_id=p_family_id and p.archived_at is null) then return private.err('forbidden'); end if;
 if p_from is null or p_to is null or p_from<date '0001-01-01' or p_to>date '9999-12-31' or p_to<p_from
    then return private.err('validation_error'); end if;
 if p_to-p_from>30 or p_limit is null or p_limit not between 1 and 100 or (p_after_date is null)<>(p_after_id is null)
   or (p_after_date is not null and p_after_date not between p_from and p_to) then return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(private.school_event_snapshot(e.item,actor,guardian) order by e.event_date,e.id),'[]'::jsonb)
 into items from (select e as item,e.event_date,e.id from public.school_events e
 where e.family_id=p_family_id and e.cancelled_at is null and e.event_date between p_from and p_to
  and (p_after_date is null or (e.event_date,e.id)>(p_after_date,p_after_id))
  and exists(select 1 from public.school_event_participants s join public.profiles p on p.id=s.child_profile_id
   where s.school_event_id=e.id and p.archived_at is null and p.child_family_id=p_family_id and (kid is null or s.child_profile_id=kid))
 order by e.event_date,e.id limit p_limit) e;
 return private.ok(jsonb_build_object('familyId',p_family_id,'childId',kid,'from',to_char(p_from,'YYYY-MM-DD'),'to',to_char(p_to,'YYYY-MM-DD'),'events',items));
end $$;

create function public.save_school_event(p_family_id uuid,p_event_id uuid,p_expected_version text,p_title text,
 p_event_type text,p_description text,p_date date,p_time time,p_participant_ids uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; guardian boolean; kind text; title_clean text; description_clean text; participants uuid[];
 current_participants uuid[]; item public.school_events%rowtype; expected bigint; ts timestamptz;
begin
 if not private.lock_school_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile(); guardian:=coalesce(private.is_active_guardian(p_family_id),false);
 kind:=case when guardian then 'guardian' else 'child' end;
 title_clean:=private.profile_name_trim(p_title);
 description_clean:=nullif(private.profile_name_trim(p_description),'');
 if p_event_id is null or title_clean is null or length(title_clean) not between 1 and 120
    or p_event_type is null or p_event_type not in ('exam','assignment','presentation','trip','other')
    or (description_clean is not null and length(description_clean)>1000)
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or (p_time is not null and (p_time>=time '24:00' or extract(second from p_time)<>0))
    or p_participant_ids is null or cardinality(p_participant_ids) not between 1 and 100
    or exists(select 1 from unnest(p_participant_ids) u where u is null)
 then return private.err('validation_error'); end if;
 select array_agg(distinct u order by u) into participants from unnest(p_participant_ids) u;
 if exists(select 1 from unnest(participants) u where not exists(select 1 from public.profiles p
  where p.id=u and p.kind='child' and p.child_family_id=p_family_id and p.archived_at is null))
 then return private.err('forbidden'); end if;
 if not guardian and participants is distinct from array[actor] then return private.err('forbidden'); end if;
 if p_expected_version is not null then
  if p_expected_version !~ '^[1-9][0-9]{0,18}$' then return private.err('validation_error'); end if;
  if p_expected_version::numeric>9223372036854775807 then return private.err('validation_error'); end if;
  expected:=p_expected_version::bigint;
 end if;
 -- Family row serializes membership/device revocation and sibling mutations.
 -- Lock event only after family; avoid cross-family record or disclosure.
 select * into item from public.school_events where id=p_event_id and family_id=p_family_id for update;
 if not found then
  if expected is not null then return private.err('forbidden'); end if;
  ts:=clock_timestamp();
  insert into public.school_events(id,family_id,created_by,creator_kind,title,event_type,description,event_date,event_time,created_at,updated_at)
   values(p_event_id,p_family_id,actor,kind,title_clean,p_event_type,description_clean,p_date,p_time,ts,ts)
   on conflict(id) do nothing returning * into item;
  if not found then return private.err('conflict'); end if;
  insert into public.school_event_participants(school_event_id,child_profile_id) select item.id,u from unnest(participants) u;
  return private.ok(private.school_event_snapshot(item,actor,guardian));
 end if;
 if not guardian and item.created_by<>actor then return private.err('forbidden'); end if;
 -- Do not mutate a record hidden because all its participants are archived.
 -- This also prevents returning an empty participant projection after commit.
 if not exists(select 1 from public.school_event_participants s join public.profiles p on p.id=s.child_profile_id
  where s.school_event_id=item.id and p.child_family_id=p_family_id and p.archived_at is null)
 then return private.err('forbidden'); end if;
 if item.creator_kind='child' and participants is distinct from array[item.created_by] then return private.err('forbidden'); end if;
 if item.cancelled_at is not null then return private.err('conflict'); end if;
 select array_agg(child_profile_id order by child_profile_id) into current_participants
 from public.school_event_participants where school_event_id=item.id;
 if expected is null then
  -- Retry create with same ID only for original actor and untouched version/payload.
  if item.created_by=actor and item.version=1 and row(item.title,item.event_type,item.description,item.event_date,item.event_time,current_participants)
   is not distinct from row(title_clean,p_event_type,description_clean,p_date,p_time,participants)
  then return private.ok(private.school_event_snapshot(item,actor,guardian)); end if;
  return private.err('conflict');
 end if;
 if item.version<>expected or item.version=9223372036854775807 then return private.err('conflict'); end if;
 ts:=greatest(clock_timestamp(),item.updated_at);
 update public.school_events set title=title_clean,event_type=p_event_type,description=description_clean,event_date=p_date,event_time=p_time,
   version=version+1,updated_at=ts where id=item.id returning * into item;
 delete from public.school_event_participants where school_event_id=item.id and child_profile_id<>all(participants);
 insert into public.school_event_participants(school_event_id,child_profile_id) select item.id,u from unnest(participants) u on conflict do nothing;
 return private.ok(private.school_event_snapshot(item,actor,guardian));
end $$;

create function public.cancel_school_event(p_family_id uuid,p_event_id uuid,p_expected_version text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid; guardian boolean; item public.school_events%rowtype; expected bigint; ts timestamptz;
begin
 if not private.lock_school_family(p_family_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile(); guardian:=coalesce(private.is_active_guardian(p_family_id),false);
 if p_event_id is null or p_expected_version is null or p_expected_version !~ '^[1-9][0-9]{0,18}$' then return private.err('validation_error'); end if;
 if p_expected_version::numeric>9223372036854775807 then return private.err('validation_error'); end if;
 expected:=p_expected_version::bigint;
 select * into item from public.school_events where id=p_event_id and family_id=p_family_id for update;
 if not found or (not guardian and item.created_by<>actor) then return private.err('forbidden'); end if;
 -- Do not mutate a record hidden because all its participants are archived.
 -- This also prevents returning an empty participant projection after commit.
 if not exists(select 1 from public.school_event_participants s join public.profiles p on p.id=s.child_profile_id
  where s.school_event_id=item.id and p.child_family_id=p_family_id and p.archived_at is null)
 then return private.err('forbidden'); end if;
 if item.cancelled_at is not null then
  if item.version-1=expected then return private.ok(private.school_event_snapshot(item,actor,guardian)); end if;
  return private.err('conflict');
 end if;
 if item.version<>expected or item.version=9223372036854775807 then return private.err('conflict'); end if;
 ts:=greatest(clock_timestamp(),item.updated_at);
 update public.school_events set cancelled_at=ts,updated_at=ts,version=version+1 where id=item.id returning * into item;
 return private.ok(private.school_event_snapshot(item,actor,guardian));
end $$;
revoke execute on function private.guard_school_event_update(),private.guard_school_event_participant_change(),private.school_event_participants_valid(uuid),
 private.check_school_event_participants(),private.school_event_scope(uuid),private.lock_school_family(uuid),
 private.school_event_snapshot(public.school_events,uuid,boolean) from public,anon,authenticated;
revoke execute on function public.list_school_events(uuid,uuid,date,date,integer,date,uuid),
 public.save_school_event(uuid,uuid,text,text,text,text,date,time,uuid[]),public.cancel_school_event(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_school_events(uuid,uuid,date,date,integer,date,uuid),
 public.save_school_event(uuid,uuid,text,text,text,text,date,time,uuid[]),public.cancel_school_event(uuid,uuid,text) to authenticated;
