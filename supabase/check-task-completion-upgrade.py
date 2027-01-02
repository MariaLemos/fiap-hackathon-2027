#!/usr/bin/env python3
"""CI-only populated B10.2/B11 migration upgrade; never target a linked database."""
import json
import os
from pathlib import Path
import subprocess

BEFORE_VERSION = "20261228211000"
UPGRADE_VERSION = "20261228212000"
# This B11 candidate extends the same populated upgrade; no additional reset.
# The v7 migration is conditional on the exact Cron prefix being integrated.
B11_VERSION = "20261228215000"
B11_MIGRATION = "20261228215000_rewards_redemptions.sql"
B14_VERSION = "20261228220000"
B14_MIGRATION = "20261228220000_school_events.sql"

LEGACY_HISTORY = """
begin;
set local role authenticated;
do $b11$ begin perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true); end $b11$;
select public.get_points_history((select id from public.profiles where display_name='B10 upgrade child'));
rollback;
"""

B11_REDEMPTION_CHECK = """
begin;
set local role authenticated;
do $b11$
declare fam uuid; kid uuid; offer uuid:='31000000-0000-4000-8000-000000000011';
 op uuid:='31000000-0000-4000-8000-000000000012';
 legacy jsonb; movements jsonb; redeemed jsonb; replay jsonb; debit jsonb; redemption_id uuid;
 old_rows jsonb; new_rows jsonb;
begin
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
 select id into strict fam from public.families where name='B10 upgrade family';
 select id into strict kid from public.profiles where display_name='B10 upgrade child';
 select jsonb_agg(to_jsonb(h) order by h.id) into old_rows from public.points_history_entries h where h.child_profile_id=kid;
 if jsonb_array_length(old_rows) is distinct from 3 or exists(
   select 1 from jsonb_array_elements(old_rows) h where h->'reward_redemption_id' is distinct from 'null'::jsonb
   or (h->>'amount')::bigint<=0 or h->>'task_occurrence_id' is null)
 then raise exception 'historic B10 ledger origin missing'; end if;
 legacy:=public.get_points_history(kid);
 movements:=public.get_points_movements(kid);
 if legacy->>'ok' is distinct from 'true' or movements->>'ok' is distinct from 'true'
   or jsonb_array_length(legacy->'data'->'entries') is distinct from 3
   or (select jsonb_agg(v-'kind' order by n) from jsonb_array_elements(movements->'data'->'entries') with ordinality e(v,n))
      is distinct from legacy->'data'->'entries'
 then raise exception 'legacy history changed before redeemed reward'; end if;
 if public.save_reward(fam,offer,null,'Upgrade reward',null,'star','4')->>'ok' is distinct from 'true'
 then raise exception 'upgrade reward creation failed'; end if;
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
 redeemed:=public.redeem_reward(fam,kid,offer,op,'1','4');
 if redeemed->>'ok' is distinct from 'true' or redeemed->'data'->>'balance' is distinct from '11'
 then raise exception 'upgraded wallet debit failed'; end if;
 redemption_id:=(redeemed->'data'->'redemption'->>'id')::uuid;
 replay:=public.redeem_reward(fam,kid,offer,op,'1','4');
 if replay is distinct from redeemed then raise exception 'upgraded redemption replay charged again'; end if;
 if public.get_points_history() is distinct from legacy then raise exception 'B10 credit API changed after debit'; end if;
 movements:=public.get_points_movements();
 if movements->>'ok' is distinct from 'true'
   or jsonb_array_length(movements->'data'->'entries') is distinct from 4
   or (select sum((v->>'amount')::bigint) from jsonb_array_elements(movements->'data'->'entries') v) is distinct from 11
   or (select jsonb_agg(v-'kind' order by n) from jsonb_array_elements(movements->'data'->'entries') with ordinality e(v,n)
       where v->>'kind'='credit') is distinct from legacy->'data'->'entries'
 then raise exception 'B11 signed history does not reconcile'; end if;
 select v into strict debit from jsonb_array_elements(movements->'data'->'entries') v where v->>'kind'='debit';
 if debit->>'redemptionId' is distinct from redemption_id::text
   or debit->>'title' is distinct from 'Upgrade reward' or debit->>'amount' is distinct from '-4'
   or debit->>'actorId' is distinct from kid::text or debit ? 'occurrenceId'
   or debit->>'createdAt' is distinct from redeemed->'data'->'redemption'->>'redeemedAt'
 then raise exception 'signed debit origin/provenance changed'; end if;
 if public.get_points_wallet()->'data'->>'balance' is distinct from '11' then raise exception 'wallet differs from signed ledger'; end if;
 select jsonb_agg(to_jsonb(h) order by h.id) into new_rows from public.points_history_entries h
 where h.child_profile_id=kid and h.reward_redemption_id is null;
 if new_rows is distinct from old_rows then raise exception 'B10 credit rows rewritten by B11'; end if;
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
 if public.get_points_history(kid) is distinct from legacy or public.get_points_movements(kid) is distinct from movements
 then raise exception 'guardian and child see different upgraded histories'; end if;
end $b11$;
reset role;
rollback;
"""

B14_EVENT_CHECK = """
begin;
set local role authenticated;
do $b14$
declare fam uuid; kid uuid; event_id uuid:='31000000-0000-4000-8000-000000000014';
 saved jsonb; replay jsonb; listing jsonb; hist jsonb;
begin
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
 select id into strict fam from public.families where name='B10 upgrade family';
 select id into strict kid from public.profiles where display_name='B10 upgrade child';
 hist:=public.get_points_movements(kid);
 saved:=public.save_school_event(fam,event_id,null,'Upgrade event','exam',null,'2027-01-01',null,array[kid]);
 if saved->>'ok' is distinct from 'true' or saved->'data'->>'version' is distinct from '1'
 then raise exception 'B14 event creation with populated family failed'; end if;
 replay:=public.save_school_event(fam,event_id,null,'Upgrade event','exam',null,'2027-01-01',null,array[kid]);
 if replay is distinct from saved then raise exception 'B14 create replay changed event'; end if;
 listing:=public.list_school_events(fam,kid,'2027-01-01','2027-01-01');
 if listing->>'ok' is distinct from 'true'
 or jsonb_array_length(listing->'data'->'events') is distinct from 1
 or listing->'data'->'events'->0->>'id' is distinct from event_id::text
 then raise exception 'B14 event absent in populated family'; end if;
 if public.cancel_school_event(fam,event_id,'1')->>'ok' is distinct from 'true'
 then raise exception 'B14 event cancellation failed'; end if;
 listing:=public.list_school_events(fam,kid,'2027-01-01','2027-01-01');
 if listing->>'ok' is distinct from 'true' or jsonb_array_length(listing->'data'->'events') is distinct from 0
 then raise exception 'B14 cancelled event remained visible'; end if;
 if public.get_points_movements(kid) is distinct from hist then raise exception 'B14 event changed points history'; end if;
end $b14$;
reset role;
rollback;
"""

COMMAND = ["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"]

# Fixed fictional identities, same role/JWT claim harness used by pgTAP.
# Only identity fixtures are inserted directly; tasks, execution, approval
# and wallet mutations must go through the real pre-upgrade public RPCs.
LEGACY_FIXTURE = """
begin;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('31000000-0000-4000-8000-000000000001','upgrade-guardian@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('31000000-0000-4000-8000-000000000002',null,null,true,'authenticated','authenticated',now(),now());
set local role authenticated;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
do $$
declare fam uuid;
begin
 if public.create_family('B10 upgrade family','B10 upgrade guardian','America/Sao_Paulo')->>'ok' is distinct from 'true' then raise exception 'legacy family setup'; end if;
 select id into strict fam from public.families where name='B10 upgrade family';
 if public.create_child(fam,'B10 upgrade child','star')->>'ok' is distinct from 'true' then raise exception 'legacy child setup'; end if;
end $$;
reset role;
insert into private.profile_access(auth_user_id,profile_id,access_kind)
 select '31000000-0000-4000-8000-000000000002',id,'child_device'
 from public.profiles where display_name='B10 upgrade child';
set local role authenticated;
do $$
declare fam uuid; kid uuid; day date; label text; mode text; pts int; oid uuid; step_id uuid;
begin
 select id into strict fam from public.families where name='B10 upgrade family';
 select id into strict kid from public.profiles where display_name='B10 upgrade child';
 day:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
 for label,mode,pts in values ('self','self',3),('approved','guardian',5),('awaiting','guardian',7),('assisted','guardian',0) loop
  if public.save_task_definition(fam,null,jsonb_build_object('title','B10 upgrade '||label,'description',null,'category','routine','iconKey','book',
       'durationMinutes',5,'points',pts,'confirmationMode',mode,'recurrence','once','startsOn',day,'endsOn',null,
       'weekdays',null,'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(kid),
       'steps',jsonb_build_array(jsonb_build_object('instruction','Legacy step','durationMinutes',2))))->>'ok' is distinct from 'true'
  then raise exception 'legacy definition failed'; end if;
  select id into strict oid from public.task_occurrences where child_profile_id=kid and title='B10 upgrade '||label;
  if label='assisted' then
   if public.complete_for_child(oid)->'data'->>'status' is distinct from 'completed' then raise exception 'legacy assisted completion failed'; end if;
  else
   perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
   if public.start_my_task(oid)->>'ok' is distinct from 'true' then raise exception 'legacy start failed'; end if;
   select id into strict step_id from public.task_occurrence_steps where occurrence_id=oid;
   if public.complete_my_task_step(oid,step_id)->>'ok' is distinct from 'true' then raise exception 'legacy step failed'; end if;
   if public.submit_my_task(oid)->'data'->>'status' is distinct from (case when mode='self' then 'completed' else 'awaiting_approval' end)
   then raise exception 'legacy submission failed'; end if;
   perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
   if label='approved' then
    if public.approve_task(oid)->'data'->>'status' is distinct from 'completed' then raise exception 'legacy approval failed'; end if;
   end if;
  end if;
 end loop;
end $$;
reset role;
-- Historical guardian name currently passes PostgreSQL's ASCII-space btrim.
update public.profiles set display_name=chr(65279)||chr(9) where display_name='B10 upgrade guardian';
commit;
"""

SNAPSHOT = """
with kid as (select id from public.profiles where display_name='B10 upgrade child'),
 occ as (select o.* from public.task_occurrences o join kid k on k.id=o.child_profile_id)
select jsonb_build_object(
 'occurrences',coalesce((select jsonb_agg(to_jsonb(o) order by o.id) from occ o),'[]'::jsonb),
 'steps',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from public.task_occurrence_steps s join occ o on o.id=s.occurrence_id),'[]'::jsonb),
 'approvals',coalesce((select jsonb_agg(to_jsonb(a) order by a.id) from public.task_approvals a join occ o on o.id=a.occurrence_id),'[]'::jsonb),
 'credits',coalesce((select jsonb_agg(to_jsonb(c) order by c.id) from public.points_history_entries c join kid k on k.id=c.child_profile_id),'[]'::jsonb),
 'wallet',(select to_jsonb(w) from public.points_wallets w join kid k on k.id=w.child_profile_id));
"""
SUBMISSIONS = """
select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb)
from public.task_attempt_submissions s join public.task_occurrences o on o.id=s.occurrence_id
join public.profiles p on p.id=o.child_profile_id and p.display_name='B10 upgrade child';
"""
LEGACY_REPLAY = """
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
do $$
declare oid uuid; kid uuid;
begin
 select id into strict kid from public.profiles where display_name='B10 upgrade child';
 select id into strict oid from public.task_occurrences where child_profile_id=kid and title='B10 upgrade awaiting';
 if public.approve_task(oid)->'data'->>'status' is distinct from 'completed' then raise exception 'legacy pending approval after upgrade'; end if;
 if public.approve_task(oid)->'data'->>'status' is distinct from 'completed' then raise exception 'legacy retry after upgrade'; end if;
end $$;
reset role;
commit;
"""


PROFILE_NAME_CHECK = """
begin;
-- All mutations below are fictional disposable fixture operations, rolled back.
do $$
declare actor uuid; raw text:=chr(65279)||chr(9); sample text:=chr(9)||'Ana Á'||chr(65279);
begin
 select profile_id into strict actor from private.profile_access where auth_user_id='31000000-0000-4000-8000-000000000001';
 if (select display_name from public.profiles where id=actor) is distinct from raw then raise exception 'legacy name rewritten'; end if;
 update public.profiles set archived_at=archived_at where id=actor;
 if (select display_name from public.profiles where id=actor) is distinct from raw then raise exception 'unrelated legacy update changed name'; end if;
 begin
  update public.profiles set display_name=raw where id=actor;
  raise exception 'blank name edit accepted';
 exception when check_violation then null; end;
 begin
  insert into public.profiles(kind,display_name) values('guardian',raw);
  raise exception 'blank name insert accepted';
 exception when check_violation then null; end;
 if private.profile_name_trim(chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(32)||chr(160)||chr(5760)||chr(8192)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279)) is distinct from '' then raise exception 'ECMAScript whitespace mismatch'; end if;
 if private.profile_name_trim(sample) is distinct from 'Ana Á' or private.profile_name_trim(chr(8205)||'Ana') is distinct from chr(8205)||'Ana' then raise exception 'valid name changed'; end if;
 if private.profile_name_for_display(chr(65279),'child') is distinct from 'Criança sem nome' then raise exception 'child fallback missing'; end if;
end $$;
insert into auth.users(id,email,email_confirmed_at,is_anonymous,aud,role,created_at,updated_at) values
 ('31000000-0000-4000-8000-000000000003','upgrade-name@example.com',now(),false,'authenticated','authenticated',now(),now()),
 ('31000000-0000-4000-8000-000000000004','upgrade-invite@example.com',now(),false,'authenticated','authenticated',now(),now());
set local role authenticated;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000003',true);
do $$
declare fam uuid; reply jsonb; raw text:=chr(65279)||chr(9);
begin
 if public.create_family('Name guard family',raw,'UTC')->>'error' is distinct from 'validation_error' then raise exception 'blank family guardian accepted'; end if;
 reply:=public.create_family('Name guard family',chr(9)||'Ana Á'||chr(65279),'UTC');
 if reply->'data'->'profile'->>'displayName' is distinct from 'Ana Á' then raise exception 'valid guardian name rejected'; end if;
 select id into strict fam from public.families where name='Name guard family';
 if public.create_child(fam,chr(65279))->>'error' is distinct from 'validation_error'
    or public.create_child(fam,chr(9),'star')->>'error' is distinct from 'validation_error' then raise exception 'blank child accepted'; end if;
 reply:=public.create_child(fam,chr(9)||'João'||chr(65279),'book');
 if reply->'data'->>'displayName' is distinct from 'João' or reply->'data'->>'avatarKey' is distinct from 'book' then raise exception 'valid child name rejected'; end if;
end $$;
reset role;
do $$
declare fam uuid; token text; reply jsonb;
begin
 select id into strict fam from public.families where name='B10 upgrade family';
 token:=public.issue_guardian_invitation('31000000-0000-4000-8000-000000000001',fam,'upgrade-invite@example.com',null)->'data'->>'token';
 if token is null then raise exception 'invitation fixture failed'; end if;
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000004',true);
 set local role authenticated;
 if public.accept_guardian_invitation(token,chr(65279)||chr(9))->>'error' is distinct from 'validation_error' then raise exception 'blank invitation name accepted'; end if;
 reply:=public.accept_guardian_invitation(token,chr(65279)||'Novo Nome'||chr(9));
 if reply->'data'->'profile'->>'displayName' is distinct from 'Novo Nome' then raise exception 'valid invitation name rejected or token consumed'; end if;
 reset role;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
do $$
declare fam uuid; kid uuid; day date; oid uuid; step_id uuid; attempt uuid; entry jsonb; response jsonb;
begin
 select id into strict fam from public.families where name='B10 upgrade family';
 select id into strict kid from public.profiles where display_name='B10 upgrade child';
 response:=public.get_child_week(fam,kid,null);
 select v into strict entry from jsonb_array_elements(response->'data'->'occurrences') v where v->>'title'='B10 upgrade approved';
 if entry->'confirmation'->>'actorName' is distinct from 'Responsável sem nome'
    or entry->'confirmation'->>'actorKind' is distinct from 'guardian'
    or entry->'confirmation'->>'confirmedAt' is null then raise exception 'historical confirmation projection invalid'; end if;
 select v into strict entry from jsonb_array_elements(response->'data'->'occurrences') v where v->>'title'='B10 upgrade self';
 if entry->'confirmation'->>'actorName' is distinct from 'B10 upgrade child' then raise exception 'valid historical actor changed'; end if;
 day:=(clock_timestamp() at time zone 'America/Sao_Paulo')::date;
 if public.save_task_definition(fam,null,jsonb_build_object('title','B10 name return','description',null,'category','routine','iconKey','book',
       'durationMinutes',5,'points',2,'confirmationMode','guardian','recurrence','once','startsOn',day,'endsOn',null,
       'weekdays',null,'scheduledTime',null,'dayPeriod','morning','childIds',jsonb_build_array(kid),
       'steps',jsonb_build_array(jsonb_build_object('instruction','Name fixture step','durationMinutes',2))))->>'ok' is distinct from 'true'
 then raise exception 'return fixture definition failed'; end if;
 select id,attempt_id into strict oid,attempt from public.task_occurrences where child_profile_id=kid and title='B10 name return';
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
 if public.start_my_task(oid)->>'ok' is distinct from 'true' then raise exception 'return fixture start failed'; end if;
 select id into strict step_id from public.task_occurrence_steps where occurrence_id=oid;
 if public.complete_my_task_step(oid,step_id)->>'ok' is distinct from 'true'
    or public.submit_my_task_attempt(oid,attempt)->'data'->>'status' is distinct from 'awaiting_approval' then raise exception 'return fixture submission failed'; end if;
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
 if public.return_task_attempt(oid,attempt,'Tente novamente')->'data'->>'status' is distinct from 'returned' then raise exception 'return fixture failed'; end if;
 response:=public.get_child_week(fam,kid,null);
 select v into strict entry from jsonb_array_elements(response->'data'->'occurrences') v where v->>'id'=oid::text;
 if entry->'latestReturn'->>'actorName' is distinct from 'Responsável sem nome'
    or entry->'latestReturn'->>'feedback' is distinct from 'Tente novamente'
    or entry->'latestReturn'->>'returnedAt' is null or entry->>'attemptId' is distinct from attempt::text then raise exception 'weekly legacy return projection invalid'; end if;
 perform set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
 response:=public.get_my_day();
 select v into strict entry from jsonb_array_elements(response->'data'->'occurrences') v where v->>'id'=oid::text;
 if entry->'latestReturn'->>'actorName' is distinct from 'Responsável sem nome'
    or entry->>'attemptId' is distinct from attempt::text then raise exception 'day legacy return projection invalid'; end if;
end $$;
reset role;
rollback;
"""

def require(condition, label):
    if not condition:
        raise RuntimeError(label)

def run_stage(command, label, sql=None):
    # Only safe fixed stage labels on failure; do not print SQL, raw logs or keys.
    result=subprocess.run(command,input=sql,text=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=180,check=False)
    require(result.returncode==0,label+" failed")
    return result.stdout.strip()

def db(sql, label):
    return run_stage(COMMAND,label,sql)

def preserved_rows(before,after):
    """All prior rows and values survive; only additive columns are allowed."""
    if len(before)!=len(after):
        return False
    indexed={row["id"]:row for row in after}
    return len(indexed)==len(before) and all(row["id"] in indexed and all(indexed[row["id"]].get(k)==v and k in indexed[row["id"]] for k,v in row.items()) for row in before)

def verify_before(snapshot):
    require({o["title"]:o["status"] for o in snapshot["occurrences"]}=={
        "B10 upgrade self":"completed","B10 upgrade approved":"completed",
        "B10 upgrade awaiting":"awaiting_approval","B10 upgrade assisted":"completed"},"Legacy occurrence states incomplete")
    require(len(snapshot["occurrences"])==4 and len(snapshot["steps"])==4
        and all(s["done_at"] and s["done_by"] for s in snapshot["steps"]),"Legacy step provenance incomplete")
    require(len(snapshot["approvals"])==2 and len(snapshot["credits"])==2
        and all(a["decision"]=="approve" for a in snapshot["approvals"])
        and sum(e["amount"] for e in snapshot["credits"])==8
        and snapshot["wallet"] is not None and snapshot["wallet"]["balance"]==8,"Legacy approval/credit fixture incomplete")

def verify_upgrade(before,after,submissions):
    for key in ("occurrences","steps","approvals","credits"):
        require(preserved_rows(before[key],after[key]),"Historical "+key+" changed during upgrade")
    require(all(k in after["wallet"] and after["wallet"][k]==v for k,v in before["wallet"].items()),"Historical wallet changed during upgrade")
    attempts={o["id"]:o["attempt_id"] for o in after["occurrences"]}
    require(len(set(attempts.values()))==4 and all(attempts.values())
        and all(o["attempt_number"]==1 for o in after["occurrences"]),"Legacy first-attempt identities missing")
    expected={o["id"]:(o["attempt_id"],o["submitted_at"],o["submitted_by"]) for o in after["occurrences"]}
    actual={s["occurrence_id"]:(s["id"],s["submitted_at"],s["submitted_by"]) for s in submissions}
    require(len(submissions)==4 and actual==expected and all(s["attempt_number"]==1 for s in submissions),"Historical submission identity or provenance lost")
    require(all(a["attempt_id"]==attempts[a["occurrence_id"]] for a in after["approvals"]),"Historical approval not linked to original submission")

def main():
    # This test resets a database. Fail closed outside the dedicated hosted CI
    # job, or if any remote link/credentials are present. All commands explicitly
    # target the isolated local project; no remote URLs or user data.
    require(os.environ.get("GITHUB_ACTIONS")=="true" and os.environ.get("CI")=="1","Populated upgrade is CI-disposable only")
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL","SUPABASE_DB_PASSWORD","SUPABASE_PROJECT_REF","SUPABASE_REMOTE"))
        and not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(run_stage(["supabase","status","-o","json"],"Local status"))
    require((status.get("API_URL") or status.get("api_url")) in ("http://127.0.0.1:54321","http://localhost:54321"),"Unexpected local API target")
    require(Path("supabase/migrations/"+BEFORE_VERSION+"_confirmation_provenance.sql").is_file()
        and Path("supabase/migrations/"+UPGRADE_VERSION+"_task_attempts_returns.sql").is_file()
        and Path("supabase/migrations/"+B11_MIGRATION).is_file()
        and Path("supabase/migrations/"+B14_MIGRATION).is_file(),"Expected migration files missing")
    run_stage(["supabase","db","reset","--local","--version",BEFORE_VERSION],"Legacy migration reset")
    require(db("select to_regclass('public.task_attempt_submissions') is null;","Legacy schema check")=="t","Upgrade schema is already present")
    db(LEGACY_FIXTURE,"Legacy RPC fixture")
    before=json.loads(db(SNAPSHOT,"Legacy snapshot"))
    verify_before(before)
    history_before=json.loads(db(LEGACY_HISTORY,"Pre-upgrade B10 credit history"))
    require(history_before.get("ok") is True and len(history_before.get("data",{}).get("entries",[]))==2,"Legacy credit history incomplete")
    run_stage(["supabase","migration","up","--local"],"Apply pending migrations without reset")
    require(db("select exists(select 1 from supabase_migrations.schema_migrations where version='"+UPGRADE_VERSION+"');","Upgrade history check")=="t","Upgrade migration not applied")
    require(db("select exists(select 1 from supabase_migrations.schema_migrations where version='"+B11_VERSION+"');","B11 upgrade history check")=="t","B11 migration not applied")
    require(db("select exists(select 1 from supabase_migrations.schema_migrations where version='"+B14_VERSION+"');","B14 upgrade history check")=="t","B14 migration not applied")
    after=json.loads(db(SNAPSHOT,"Upgraded snapshot"))
    submissions=json.loads(db(SUBMISSIONS,"Backfilled submissions"))
    verify_upgrade(before,after,submissions)
    require(all("reward_redemption_id" in e and e["reward_redemption_id"] is None for e in after["credits"]),"Historic credits have a debit origin")
    require(json.loads(db(LEGACY_HISTORY,"Post-upgrade B10 credit history"))==history_before,"B10 credit API changed across upgrade")
    db(LEGACY_REPLAY,"Legacy RPC replay")
    replayed=json.loads(db(SNAPSHOT,"Replay snapshot"))
    require(replayed["wallet"]["balance"]==15 and len(replayed["credits"])==3 and len(replayed["approvals"])==3,"Legacy approval retry double-credited or lost history")
    require(json.loads(db(SUBMISSIONS,"Replay submissions"))==submissions,"Legacy approval rewrote submission history")
    db(PROFILE_NAME_CHECK,"Profile name validation and legacy projections")
    db(B11_REDEMPTION_CHECK,"B11 populated signed ledger and legacy history")
    require(json.loads(db(SNAPSHOT,"B11 fixture rollback snapshot"))==replayed,"B11 rollback changed populated fixture")
    db(B14_EVENT_CHECK,"B14 populated B10/B11 family school event/replay/cancel")
    require(json.loads(db(SNAPSHOT,"B14 fixture rollback snapshot"))==replayed,"B14 rollback changed populated fixture")
    print("B14 populated legacy family, task/points history and event replay/cancel: PASS")
    print("B11 populated B10 credits, legacy credit history and signed debit/replay: PASS")
    print("B10 populated migration upgrade and legacy RPC compatibility: PASS")
    print("B10 ECMAScript profile names, legacy actor provenance and name-specific trigger: PASS")

if __name__=="__main__":
    main()
