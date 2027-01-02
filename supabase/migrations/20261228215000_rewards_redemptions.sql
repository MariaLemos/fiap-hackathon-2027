-- B11 LOCAL DRAFT ONLY. Reserve final timestamp after the B05/Cron lineage.
-- Additive rewards and a distinct immutable debit origin. No refund or bonus.
create table public.rewards(
 id uuid primary key default gen_random_uuid(),
 family_id uuid not null references public.families(id),
 title text not null check(length(private.profile_name_trim(title)) between 1 and 120 and title=private.profile_name_trim(title)),
 description text check(description is null or length(description)<=1000),
 icon_key text check(icon_key is null or icon_key in ('star','book','tooth','home','sports','sleep','meal')),
 cost bigint not null check(cost>0),
 version bigint not null default 1 check(version>0),
 created_by uuid not null references public.profiles(id),
 created_at timestamptz not null default clock_timestamp(),
 archived_at timestamptz,
 unique(id,family_id),
 check(archived_at is null or archived_at>=created_at)
);
create index rewards_family_catalog on public.rewards(family_id,created_at desc,id desc) where archived_at is null;
create table public.reward_redemptions(
 id uuid primary key default gen_random_uuid(),
 reward_id uuid not null,
 family_id uuid not null references public.families(id),
 child_profile_id uuid not null references public.points_wallets(child_profile_id),
 actor_profile_id uuid not null references public.profiles(id),
 actor_name text not null check(length(private.profile_name_trim(actor_name)) between 1 and 100),
 operation_key uuid not null,
 offer_version bigint not null check(offer_version>0),
 title text not null check(length(private.profile_name_trim(title)) between 1 and 120 and title=private.profile_name_trim(title)),
 cost bigint not null check(cost>0),
 redeemed_at timestamptz not null default clock_timestamp(),
 status text not null default 'redeemed',
 fulfilled_at timestamptz,
 fulfilled_by uuid references public.profiles(id),
 fulfilled_by_name text check(fulfilled_by_name is null or length(private.profile_name_trim(fulfilled_by_name)) between 1 and 100),
 foreign key(reward_id,family_id) references public.rewards(id,family_id),
 unique(child_profile_id,operation_key),
 unique(id,child_profile_id),
 check((status='redeemed' and fulfilled_at is null and fulfilled_by is null and fulfilled_by_name is null)
    or (status='fulfilled' and fulfilled_at is not null and fulfilled_at>=redeemed_at
        and fulfilled_by is not null and fulfilled_by_name is not null))
);
create index reward_redemptions_child_date on public.reward_redemptions(child_profile_id,redeemed_at desc,id desc);
alter table public.rewards enable row level security;
alter table public.reward_redemptions enable row level security;
-- RPC-only: default-deny policies with no direct authenticated grants.
revoke all on public.rewards,public.reward_redemptions from public,anon,authenticated;

-- Preserve every existing credit and its unique occurrence; the new origin is
-- optional but exclusive. The existing credit RPC continues inserting no debit id.
alter table public.points_history_entries drop constraint points_history_entries_amount_check;
alter table public.points_history_entries alter column task_occurrence_id drop not null;
alter table public.points_history_entries add column reward_redemption_id uuid unique;
alter table public.points_history_entries add constraint points_history_redemption_child_fk
 foreign key(reward_redemption_id,child_profile_id) references public.reward_redemptions(id,child_profile_id);
alter table public.points_history_entries add constraint points_history_origin_sign_check
 check((amount>0 and task_occurrence_id is not null and reward_redemption_id is null)
    or (amount<0 and task_occurrence_id is null and reward_redemption_id is not null));

create function private.guard_reward_redemption_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then raise exception 'immutable redemption invariant' using errcode='23514'; end if;
 if row(new.id,new.reward_id,new.family_id,new.child_profile_id,new.actor_profile_id,new.actor_name,
        new.operation_key,new.offer_version,new.title,new.cost,new.redeemed_at)
    is distinct from row(old.id,old.reward_id,old.family_id,old.child_profile_id,old.actor_profile_id,old.actor_name,
        old.operation_key,old.offer_version,old.title,old.cost,old.redeemed_at)
    or old.status <> 'redeemed' or new.status <> 'fulfilled' then
  raise exception 'immutable redemption invariant' using errcode='23514';
 end if;
 return new;
end $$;
create trigger guard_reward_redemption_update before update or delete on public.reward_redemptions
 for each row execute function private.guard_reward_redemption_update();

create function private.guard_reward_ledger_origin() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='DELETE' then
  if old.reward_redemption_id is not null then raise exception 'immutable reward debit invariant' using errcode='23514'; end if;
  return old;
 end if;
 if TG_OP='UPDATE' and (old.reward_redemption_id is not null or new.reward_redemption_id is not null)
 then raise exception 'immutable reward debit invariant' using errcode='23514'; end if;
 if new.reward_redemption_id is not null and not exists(
  select 1 from public.reward_redemptions r where r.id=new.reward_redemption_id
  and r.child_profile_id=new.child_profile_id and new.amount=-r.cost
  and new.actor_profile_id=r.actor_profile_id and new.created_at=r.redeemed_at
 ) then raise exception 'reward ledger source invariant' using errcode='23514'; end if;
 return new;
end $$;
create trigger guard_reward_ledger_origin before insert or update or delete on public.points_history_entries
 for each row execute function private.guard_reward_ledger_origin();

-- Contract transports bigint as canonical decimal text, avoiding JS loss.
create function private.reward_positive_bigint(p_value text) returns bigint
language plpgsql immutable set search_path='' as $$
begin
 if p_value is null or p_value !~ '^[1-9][0-9]{0,18}$' then return null; end if;
 if p_value::numeric>9223372036854775807::numeric then return null; end if;
 return p_value::bigint;
end $$;
create function private.reward_catalog_scope(p_family_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(private.is_active_guardian(p_family_id),false) or exists(
  select 1 from public.profiles p join public.families f on f.id=p.child_family_id
  where p.id=private.active_profile() and p.kind='child' and p.archived_at is null
  and p.child_family_id=p_family_id and f.archived_at is null)
$$;
create function private.reward_child_scope(p_family_id uuid,p_child_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=p_child_id and p.kind='child'
  and p.child_family_id=p_family_id and p.archived_at is null and private.can_access_child(p.id))
$$;
-- As in B04/B08/B10: family lock first, then fresh authorization in a
-- separate statement inside this volatile function after waiting.
create function private.lock_reward_child(p_family_id uuid,p_child_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare still_authorized boolean;
begin
 if not private.reward_child_scope(p_family_id,p_child_id) then return false; end if;
 perform 1 from public.families where id=p_family_id and archived_at is null for no key update;
 if not found then return false; end if;
 select private.reward_child_scope(p_family_id,p_child_id) into still_authorized;
 return coalesce(still_authorized,false);
end $$;
create function private.reward_snapshot(p_reward public.rewards) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',p_reward.id,'familyId',p_reward.family_id,'title',p_reward.title,
 'description',p_reward.description,'iconKey',p_reward.icon_key,'cost',p_reward.cost::text,
 'version',p_reward.version::text,'createdAt',p_reward.created_at,'archivedAt',p_reward.archived_at)
$$;
create function private.redemption_snapshot(p_redemption public.reward_redemptions) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',p_redemption.id,'familyId',p_redemption.family_id,
  'rewardId',p_redemption.reward_id,'childId',p_redemption.child_profile_id,
  'operationKey',p_redemption.operation_key,'offerVersion',p_redemption.offer_version::text,
  'title',p_redemption.title,'cost',p_redemption.cost::text,'actorId',p_redemption.actor_profile_id,
  'actorName',p_redemption.actor_name,'redeemedAt',p_redemption.redeemed_at,'status',p_redemption.status,
  'fulfilledAt',p_redemption.fulfilled_at,'fulfilledById',p_redemption.fulfilled_by,
  'fulfilledByName',p_redemption.fulfilled_by_name)
$$;

create function public.list_rewards(p_family_id uuid,p_limit integer default 50,
 p_before_created_at timestamptz default null,p_before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare items jsonb;
begin
 if not private.reward_catalog_scope(p_family_id) then return private.err('forbidden'); end if;
 if p_limit is null or p_limit not between 1 and 100 or (p_before_created_at is null)<>(p_before_id is null) then
  return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) into items from (
  select r.created_at,r.id,private.reward_snapshot(r) row_data from public.rewards r
  where r.family_id=p_family_id and r.archived_at is null
   and (p_before_created_at is null or (r.created_at,r.id)<(p_before_created_at,p_before_id))
  order by r.created_at desc,r.id desc limit p_limit) page;
 return private.ok(jsonb_build_object('familyId',p_family_id,'rewards',items));
end $$;
create function public.save_reward(p_family_id uuid,p_reward_id uuid,p_expected_version text,p_title text,
 p_description text,p_icon_key text,p_cost text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare offer public.rewards%rowtype; price bigint; expected bigint;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 price:=private.reward_positive_bigint(p_cost); expected:=private.reward_positive_bigint(p_expected_version);
 if p_title is null or length(p_title)>120 or length(private.profile_name_trim(p_title)) not between 1 and 120
   or (p_description is not null and length(p_description)>1000)
   or (p_icon_key is not null and p_icon_key not in ('star','book','tooth','home','sports','sleep','meal'))
   or price is null or p_reward_id is null
   or (p_expected_version is not null and expected is null) then return private.err('validation_error'); end if;
 -- New offers use a client UUID, which is also the creation idempotency key.
 -- A cross-family concurrent collision cannot produce a second row.
 if p_expected_version is null then
  insert into public.rewards(id,family_id,title,description,icon_key,cost,created_by)
  values(p_reward_id,p_family_id,private.profile_name_trim(p_title),nullif(private.profile_name_trim(p_description),''),p_icon_key,price,private.active_profile())
  on conflict(id) do nothing returning * into offer;
  if not found then
   select * into offer from public.rewards where id=p_reward_id and family_id=p_family_id
    and created_by=private.active_profile() for update;
   if not found then return private.err('conflict'); end if;
   if offer.version<>1 or offer.archived_at is not null or offer.cost<>price
    or offer.title is distinct from private.profile_name_trim(p_title)
    or offer.description is distinct from nullif(private.profile_name_trim(p_description),'')
    or offer.icon_key is distinct from p_icon_key then return private.err('conflict'); end if;
  end if;
 else
  select * into offer from public.rewards where id=p_reward_id and family_id=p_family_id for update;
  if not found then return private.err('forbidden'); end if;
  if offer.archived_at is not null or offer.version<>expected or offer.version=9223372036854775807 then
   return private.err('conflict'); end if;
  update public.rewards set title=private.profile_name_trim(p_title),description=nullif(private.profile_name_trim(p_description),''),icon_key=p_icon_key,
   cost=price,version=version+1 where id=offer.id returning * into offer;
 end if;
 return private.ok(private.reward_snapshot(offer));
end $$;
create function public.archive_reward(p_family_id uuid,p_reward_id uuid,p_expected_version text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare offer public.rewards%rowtype; expected bigint;
begin
 if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
 expected:=private.reward_positive_bigint(p_expected_version);
 if p_reward_id is null or expected is null then return private.err('validation_error'); end if;
 select * into offer from public.rewards where id=p_reward_id and family_id=p_family_id for update;
 if not found then return private.err('forbidden'); end if;
 if offer.archived_at is not null or offer.version<>expected or offer.version=9223372036854775807 then
  return private.err('conflict'); end if;
 update public.rewards set archived_at=clock_timestamp(),version=version+1 where id=offer.id returning * into offer;
 return private.ok(private.reward_snapshot(offer));
end $$;
create function public.list_reward_redemptions(p_family_id uuid,p_child_id uuid,p_limit integer default 50,
 p_before_redeemed_at timestamptz default null,p_before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare items jsonb;
begin
 if not private.reward_child_scope(p_family_id,p_child_id) then return private.err('forbidden'); end if;
 if p_limit is null or p_limit not between 1 and 100 or (p_before_redeemed_at is null)<>(p_before_id is null) then
  return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(row_data order by redeemed_at desc,id desc),'[]'::jsonb) into items from (
  select r.redeemed_at,r.id,private.redemption_snapshot(r) row_data from public.reward_redemptions r
  where r.family_id=p_family_id and r.child_profile_id=p_child_id
   and (p_before_redeemed_at is null or (r.redeemed_at,r.id)<(p_before_redeemed_at,p_before_id))
  order by r.redeemed_at desc,r.id desc limit p_limit) page;
 return private.ok(jsonb_build_object('familyId',p_family_id,'childId',p_child_id,'redemptions',items));
end $$;

create function public.redeem_reward(p_family_id uuid,p_child_id uuid,p_reward_id uuid,p_operation_key uuid,
 p_expected_version text,p_expected_cost text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare offer public.rewards%rowtype; redemption public.reward_redemptions%rowtype; actor uuid; actor_name text;
 expected bigint; price bigint; current_balance bigint; ts timestamptz;
begin
 if not private.lock_reward_child(p_family_id,p_child_id) then return private.err('forbidden'); end if;
 actor:=private.active_profile();
 if actor is null or not private.reward_child_scope(p_family_id,p_child_id) then return private.err('forbidden'); end if;
 expected:=private.reward_positive_bigint(p_expected_version);price:=private.reward_positive_bigint(p_expected_cost);
 if p_operation_key is null or p_reward_id is null or expected is null or price is null then return private.err('validation_error'); end if;
 -- Resolve an authorized idempotent replay before evaluating the current offer.
 select * into redemption from public.reward_redemptions
 where child_profile_id=p_child_id and operation_key=p_operation_key;
 if found then
  if redemption.family_id<>p_family_id or redemption.reward_id<>p_reward_id or redemption.actor_profile_id<>actor
     or redemption.offer_version<>expected or redemption.cost<>price then return private.err('conflict'); end if;
  select balance into current_balance from public.points_wallets where child_profile_id=p_child_id;
  if not found then raise exception 'wallet replay invariant' using errcode='23514'; end if;
  return private.ok(jsonb_build_object('redemption',private.redemption_snapshot(redemption),'balance',current_balance::text));
 end if;
 select * into offer from public.rewards where id=p_reward_id and family_id=p_family_id for update;
 if not found then return private.err('forbidden'); end if;
 if offer.archived_at is not null or offer.version<>expected or offer.cost<>price then return private.err('conflict'); end if;
 select balance into current_balance from public.points_wallets where child_profile_id=p_child_id for update;
 if not found then return private.err('invalid_state'); end if;
 if current_balance<price then return private.err('insufficient_points'); end if;
 select private.profile_name_for_display(p.display_name,p.kind) into actor_name from public.profiles p where p.id=actor and p.archived_at is null;
 if not found or not private.reward_child_scope(p_family_id,p_child_id) or private.active_profile() is distinct from actor
 then return private.err('forbidden'); end if;
 ts:=clock_timestamp();
 update public.points_wallets set balance=balance-price,updated_at=ts
 where child_profile_id=p_child_id and balance>=price returning balance into current_balance;
 if not found then raise exception 'wallet debit invariant' using errcode='23514'; end if;
 insert into public.reward_redemptions(reward_id,family_id,child_profile_id,actor_profile_id,actor_name,
   operation_key,offer_version,title,cost,redeemed_at)
 values(offer.id,p_family_id,p_child_id,actor,actor_name,p_operation_key,offer.version,offer.title,offer.cost,ts)
 returning * into redemption;
 insert into public.points_history_entries(child_profile_id,amount,reward_redemption_id,actor_profile_id,created_at)
 values(p_child_id,-offer.cost,redemption.id,actor,ts);
 return private.ok(jsonb_build_object('redemption',private.redemption_snapshot(redemption),'balance',current_balance::text));
end $$;

create function public.fulfill_reward(p_family_id uuid,p_child_id uuid,p_redemption_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare redemption public.reward_redemptions%rowtype; actor uuid; fulfiller_display_name text;
begin
 if not private.lock_guardian_family(p_family_id) or not private.reward_child_scope(p_family_id,p_child_id)
 then return private.err('forbidden'); end if;
 select * into redemption from public.reward_redemptions
 where id=p_redemption_id and family_id=p_family_id and child_profile_id=p_child_id for update;
 if not found then return private.err('forbidden'); end if;
 if redemption.status='fulfilled' then return private.ok(private.redemption_snapshot(redemption)); end if;
 actor:=private.active_profile();
 if actor is null or not coalesce(private.is_active_guardian(p_family_id),false) then return private.err('forbidden'); end if;
 select private.profile_name_for_display(p.display_name,p.kind) into fulfiller_display_name from public.profiles p where p.id=actor and p.kind='guardian' and p.archived_at is null;
 if not found then return private.err('forbidden'); end if;
 update public.reward_redemptions set status='fulfilled',fulfilled_at=clock_timestamp(),fulfilled_by=actor,fulfilled_by_name=fulfiller_display_name
 where id=redemption.id returning * into redemption;
 return private.ok(private.redemption_snapshot(redemption));
end $$;

-- Preserve the legacy credit-only get_points_history RPC for the installed B10 APK. B11 clients call the signed movement endpoint.
create function public.get_points_movements(p_child_id uuid default null,p_limit integer default 50,
 p_before_created_at timestamptz default null,p_before_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare kid uuid; entries jsonb;
begin
 kid:=coalesce(p_child_id,private.active_profile());
 if kid is null or not private.can_access_child(kid) then return private.err('forbidden'); end if;
 if p_limit is null or p_limit not between 1 and 100 or (p_before_created_at is null)<>(p_before_id is null) then
  return private.err('validation_error'); end if;
 select coalesce(jsonb_agg(row_data order by created_at desc,id desc),'[]'::jsonb) into entries
 from (select h.created_at,h.id,jsonb_build_object('id',h.id,'amount',h.amount::text,
  'actorId',h.actor_profile_id,'createdAt',h.created_at)||
  case when h.task_occurrence_id is not null then
   jsonb_build_object('kind','credit','occurrenceId',h.task_occurrence_id,'title',o.title)
  else jsonb_build_object('kind','debit','redemptionId',h.reward_redemption_id,'title',r.title) end row_data
  from public.points_history_entries h
  left join public.task_occurrences o on o.id=h.task_occurrence_id
  left join public.reward_redemptions r on r.id=h.reward_redemption_id and r.child_profile_id=h.child_profile_id
  where h.child_profile_id=kid and (p_before_created_at is null or (h.created_at,h.id)<(p_before_created_at,p_before_id))
  order by h.created_at desc,h.id desc limit p_limit) page;
 return private.ok(jsonb_build_object('childId',kid,'entries',entries));
end $$;

revoke execute on function private.guard_reward_redemption_update(),private.guard_reward_ledger_origin(),
 private.reward_positive_bigint(text),private.reward_catalog_scope(uuid),private.reward_child_scope(uuid,uuid),
 private.lock_reward_child(uuid,uuid),private.reward_snapshot(public.rewards),private.redemption_snapshot(public.reward_redemptions)
 from public,anon,authenticated;
revoke execute on function public.list_rewards(uuid,integer,timestamptz,uuid),
 public.save_reward(uuid,uuid,text,text,text,text,text),public.archive_reward(uuid,uuid,text),
 public.list_reward_redemptions(uuid,uuid,integer,timestamptz,uuid),
 public.redeem_reward(uuid,uuid,uuid,uuid,text,text),public.fulfill_reward(uuid,uuid,uuid),
 public.get_points_movements(uuid,integer,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.list_rewards(uuid,integer,timestamptz,uuid),
 public.save_reward(uuid,uuid,text,text,text,text,text),public.archive_reward(uuid,uuid,text),
 public.list_reward_redemptions(uuid,uuid,integer,timestamptz,uuid),
 public.redeem_reward(uuid,uuid,uuid,uuid,text,text),public.fulfill_reward(uuid,uuid,uuid),
 public.get_points_movements(uuid,integer,timestamptz,uuid) to authenticated;
