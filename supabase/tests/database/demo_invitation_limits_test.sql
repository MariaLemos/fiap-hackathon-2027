-- Real disposable PostgreSQL checks for the approved restricted demo limits.
begin;
set local search_path=public,extensions;
select plan(25);
select ok((select relrowsecurity from pg_class where oid='private.demo_invitation_accounts'::regclass)
 and not has_table_privilege('anon','private.demo_invitation_accounts','SELECT,INSERT,UPDATE,DELETE')
 and not has_table_privilege('authenticated','private.demo_invitation_accounts','SELECT,INSERT,UPDATE,DELETE')
 and not has_table_privilege('service_role','private.demo_invitation_accounts','SELECT,INSERT,UPDATE,DELETE'),
 'Only operator can directly manage demo invitation participation');
select ok(not has_function_privilege('anon','public.issue_guardian_invitation(uuid,uuid,text,uuid)','EXECUTE')
 and not has_function_privilege('authenticated','public.issue_guardian_invitation(uuid,uuid,text,uuid)','EXECUTE')
 and has_function_privilege('service_role','public.issue_guardian_invitation(uuid,uuid,text,uuid)','EXECUTE'),
 'Only service role issues invitation');
create temp table demo_invite_actor(n integer primary key,auth_id uuid,family_id uuid);
create temp table demo_invite_recipient(n integer primary key,auth_id uuid,email text);
create temp table demo_invite_result(label text primary key,body jsonb);
update private.demo_auth_policy set restricted=true where singleton;
do $$
declare u uuid; fam uuid; address text; n integer;
begin
 for n in 1..5 loop
  u:=gen_random_uuid(); address:='b05-demo-limits-actor-'||n||'@example.com';
  insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
   values(u,address,now(),false,'authenticated','authenticated',now(),now());
  insert into private.demo_auth_origins(auth_user_id,origin) values(u,'guardian');
  perform set_config('request.jwt.claim.sub',u::text,true);
  if public.create_family('Demo invite limits '||n,'Synthetic guardian '||n,'UTC')->>'ok' is distinct from 'true'
   then raise exception 'Synthetic family setup failed'; end if;
  select f.id into strict fam from public.families f where f.name='Demo invite limits '||n;
  insert into demo_invite_actor values(n,u,fam);
 end loop;
 for n in 1..10 loop
  u:=gen_random_uuid();address:='b05-demo-limits-recipient-'||n||'@example.com';
  insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at)
   values(u,address,case when n=9 then null else now() end,false,'authenticated','authenticated',now(),now());
  insert into private.demo_auth_origins(auth_user_id,origin)
   values(u,case when n=10 then 'anonymous' else 'guardian' end);
  insert into demo_invite_recipient values(n,u,address);
 end loop;
end $$;
create function pg_temp.demo_issue(actor_number integer,address text,invitation uuid default null)
returns jsonb language sql as $$
 select public.issue_guardian_invitation(a.auth_id,a.family_id,address,invitation)
 from demo_invite_actor a where a.n=actor_number
$$;
create function pg_temp.demo_recipient(recipient_number integer) returns text language sql as $$
 select email from demo_invite_recipient where n=recipient_number
$$;
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(1))->>'error','forbidden',
 'Unenrolled verified guardian cannot reserve an attempt');
insert into private.demo_invitation_accounts(auth_user_id)
 select auth_id from demo_invite_actor where n<=4
 union all select auth_id from demo_invite_recipient where n<>8;
select is(pg_temp.demo_issue(1,'b05-unapproved-outside@example.com')->>'error','forbidden',
 'Arbitrary valid email is denied before intent');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(8))->>'error','forbidden','Verified origin without explicit enrollment denied');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(9))->>'error','forbidden','Enrolled but unconfirmed account denied');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(10))->>'error','forbidden','Enrolled converted anonymous origin denied');
select is((select count(*)::integer from private.family_invitation_audit where action in ('issued','resent')),0,
 'Denied participants do not create attempt reservations');
insert into demo_invite_result values('first',pg_temp.demo_issue(1,'  '||upper(pg_temp.demo_recipient(1))||'  '));
select is((select body->>'ok' from demo_invite_result where label='first'),'true','First normalized approved recipient reservation');
select is((select body->'data'->'invitation'->>'email' from demo_invite_result where label='first'),pg_temp.demo_recipient(1),
 'Recipient is normalized without broadening identity');
select is((select public.record_guardian_invitation_delivery(
 (body->'data'->'invitation'->>'id')::uuid,(body->'data'->>'attemptId')::uuid,false)->'data'->>'delivery'
 from demo_invite_result where label='first'),'failed','Provider failure remains an attempted reservation');
insert into demo_invite_result values('resend',pg_temp.demo_issue(1,null,
 (select (body->'data'->'invitation'->>'id')::uuid from demo_invite_result where label='first')));
select ok((select b.body->>'ok'='true' and b.body->'data'->'invitation'->>'id'=a.body->'data'->'invitation'->>'id'
 and b.body->'data'->>'token'<>a.body->'data'->>'token'
 from demo_invite_result a,demo_invite_result b where a.label='first' and b.label='resend'),
 'Resend rotates token while consuming same recipient budget');
select is((select public.record_guardian_invitation_delivery(
 (body->'data'->'invitation'->>'id')::uuid,(body->'data'->>'attemptId')::uuid,false)->'data'->>'delivery'
 from demo_invite_result where label='resend'),'failed','Second provider failure also consumes reservation');
select is(pg_temp.demo_issue(1,null,(select (body->'data'->'invitation'->>'id')::uuid from demo_invite_result where label='resend'))->>'error',
 'rate_limited','Third same-recipient resend denied even after failures');
select is(pg_temp.demo_issue(2,pg_temp.demo_recipient(1))->>'error','rate_limited','Recipient limit crosses family boundaries');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(2))->>'ok','true','Third family reservation for distinct recipient accepted');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(3))->>'error','rate_limited','Fourth family reservation denied');
-- Keep the first family reservations outside the original one-hour domain
-- window but within the approved rolling twenty-four hours.
update private.family_invitation_audit set created_at=clock_timestamp()-interval '23 hours'
 where family_id=(select family_id from demo_invite_actor where n=1)
 and action in ('issued','resent');
select is(pg_temp.demo_issue(1,pg_temp.demo_recipient(3))->>'error','rate_limited','Rolling day family cap survives hourly-window expiry');
select is(pg_temp.demo_issue(2,pg_temp.demo_recipient(1))->>'error','rate_limited','Rolling recipient day cap survives hourly expiry');
select is(pg_temp.demo_issue(2,pg_temp.demo_recipient(2))->>'ok','true','A second approved family may reserve the second recipient slot');
select is(pg_temp.demo_issue(3,pg_temp.demo_recipient(2))->>'error','rate_limited','Third recipient across a distinct family denied');
do $$
begin
 if pg_temp.demo_issue(2,pg_temp.demo_recipient(3))->>'ok' is distinct from 'true'
 or pg_temp.demo_issue(2,pg_temp.demo_recipient(4))->>'ok' is distinct from 'true'
 or pg_temp.demo_issue(3,pg_temp.demo_recipient(3))->>'ok' is distinct from 'true'
 or pg_temp.demo_issue(3,pg_temp.demo_recipient(5))->>'ok' is distinct from 'true'
 or pg_temp.demo_issue(3,pg_temp.demo_recipient(6))->>'ok' is distinct from 'true'
 or pg_temp.demo_issue(4,pg_temp.demo_recipient(4))->>'ok' is distinct from 'true'
 then raise exception 'Global cap fixture setup failed'; end if;
end $$;
select is((select count(*)::integer from private.family_invitation_audit where action in ('issued','resent')),10,
 'Exactly ten project reservations across families');
select is(pg_temp.demo_issue(4,pg_temp.demo_recipient(7))->>'error','rate_limited',
 'Eleventh project reservation denied despite unused family and recipient capacity');
update private.family_invitation_audit set created_at=clock_timestamp()-interval '25 hours'
 where action in ('issued','resent');
select is(pg_temp.demo_issue(4,pg_temp.demo_recipient(7))->>'ok','true','Expired rolling-day window restores capacity');
update private.demo_auth_policy set restricted=false where singleton;
do $$
declare n integer;
begin
 for n in 1..5 loop
  if pg_temp.demo_issue(5,'b05-domain-unregistered-'||n||'@example.com')->>'ok' is distinct from 'true'
   then raise exception 'General-domain invitation semantics regressed'; end if;
 end loop;
end $$;
select ok((select count(*)=5 from private.family_invitation_audit
 where family_id=(select family_id from demo_invite_actor where n=5) and action in ('issued','resent'))
 and pg_temp.demo_issue(5,'b05-domain-unregistered-6@example.com')->>'error'='rate_limited',
 'Unrestricted domain retains original family five per hour, no enrollment or global-demo cap');
select * from finish();
rollback;
