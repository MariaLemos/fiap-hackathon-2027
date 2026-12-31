-- Backward-compatible child avatar selection; old clients still call two arguments.
create function public.create_child(p_family_id uuid,p_display_name text,p_avatar_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare child_id uuid;
begin
  if not private.lock_guardian_family(p_family_id) then return private.err('forbidden'); end if;
  if p_display_name is null or length(btrim(p_display_name)) not between 1 and 100 then return private.err('validation_error'); end if;
  if p_avatar_key is not null and p_avatar_key not in ('star','heart','book','sports','sleep','cat','butterfly','crown') then
    return private.err('validation_error');
  end if;
  insert into public.profiles(kind,display_name,child_family_id,avatar_key)
    values('child',btrim(p_display_name),p_family_id,p_avatar_key) returning id into child_id;
  -- B10 wallet/default migrations must initialize existing children and extend this transaction.
  return private.ok(private.child_summary(child_id));
end $$;

create or replace function public.create_child(p_family_id uuid,p_display_name text) returns jsonb
language sql security definer set search_path='' as $$
  select public.create_child(p_family_id,p_display_name,null::text)
$$;

revoke execute on function public.create_child(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.create_child(uuid,text,text) to authenticated;
