#!/usr/bin/env python3
"""Disposable local Auth hook integration. Never log auth IDs, codes or secrets."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
import importlib.util
import json
import os
from pathlib import Path
import secrets
import subprocess
import uuid

spec=importlib.util.spec_from_file_location("family_access_fixture",Path(__file__).with_name("check-family-access.py"))
f=importlib.util.module_from_spec(spec);spec.loader.exec_module(f)
COMMAND=["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"]

def sql(statement):
    return subprocess.check_output(COMMAND,input=statement,text=True,stderr=subprocess.DEVNULL,timeout=20).strip()

def signup_denied(body,code,message):
    status,result=f.request(f.API+"/auth/v1/signup",body)
    f.require(status==code and isinstance(result,dict) and message in json.dumps(result),"Expected Auth hook denial")

def uid(token):
    part=token.split(".")[1]
    claims=json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))
    return str(uuid.UUID(claims["sub"]))

B10_SUFFIX=("20261228210000","20261228211000","20261228212000")
B05_DEMO_VERSION="20261228213000"
CRON_VERSION="20261228214000"
B11_VERSION="20261228215000" # Conditional local candidate, finalize after Cron.
B14_VERSION="20261228220000" # Conditional only after verified B11.

def validate_test_lineage(stage, versions, history, b09_versions):
    versions,history,b09_versions=tuple(versions),tuple(history),tuple(b09_versions)
    full_b10=b09_versions+B10_SUFFIX
    full_b05=full_b10+(B05_DEMO_VERSION,)
    full_cron=full_b05+(CRON_VERSION,)
    full_b11=full_cron+(B11_VERSION,)
    full_b14=full_b11+(B14_VERSION,)
    # Default on the exact full B10 lineage tests catalog and Auth locally.
    # The separate B09 catalog prefix remains an explicit CI stage; never
    # silently reset a database or accept a partial lineage.
    if stage=="auto":
        if versions==full_b14 and history==full_b14:
            stage="auth-b14"
        elif versions==full_b11 and history==full_b11:
            stage="auth-b11"
        elif versions==full_cron and history==full_cron:
            stage="auth-cron"
        elif versions==full_b05 and history==full_b05:
            stage="auth-b05-demo"
        elif versions==full_b10 and history==full_b10:
            stage="auth-b10"
        elif versions in (full_b10,full_b05,full_cron,full_b11,full_b14) and history==b09_versions:
            raise RuntimeError("B09 prefix requires explicit --stage catalog-b09-prefix")
        else:
            stage="all"
    if stage=="all":
        if versions in (full_b10,full_b05,full_cron,full_b11,full_b14) and history==versions:
            raise RuntimeError("Full local checkout: use its explicit Auth stage (or default auto); B09 catalog proof requires its exact prefix")
        if history!=versions:
            raise RuntimeError("Disposable migration history differs from exact checkout")
    elif stage=="catalog-b09-prefix":
        if versions not in (full_b10,full_b05,full_cron,full_b11,full_b14) or history!=b09_versions:
            raise RuntimeError("Expected exact B09 catalog prefix in B10 checkout")
    elif stage=="auth-b10":
        if versions!=full_b10 or history!=full_b10:
            raise RuntimeError("Expected exact full B10 local lineage")
    elif stage=="auth-b05-demo":
        if versions!=full_b05 or history!=full_b05:
            raise RuntimeError("Expected exact B10 and B05 restricted demo local lineage")
    elif stage=="auth-cron":
        if versions!=full_cron or history!=full_cron:
            raise RuntimeError("Expected exact B10, B05 restricted demo and Cron local lineage")
    elif stage=="auth-b11":
        if versions!=full_b11 or history!=full_b11:
            raise RuntimeError("Expected exact full B11 local lineage")
    elif stage=="auth-b14":
        if versions!=full_b14 or history!=full_b14:
            raise RuntimeError("Expected exact full B14 local lineage")
    else:
        raise RuntimeError("Unknown local Auth verification stage")
    return stage


def verify_test_lineage_dispatch(b09_versions):
    # Cheap negative/positive regression checks, independent of provider APIs.
    b09=tuple(b09_versions);b10=b09+B10_SUFFIX;b05=b10+(B05_DEMO_VERSION,);cron=b05+(CRON_VERSION,);b11=cron+(B11_VERSION,);b14=b11+(B14_VERSION,)
    for stage,versions,history,expected in (
        ("auto",b09,b09,"all"),("auto",b10,b10,"auth-b10"),
        ("catalog-b09-prefix",b10,b09,"catalog-b09-prefix"),("auth-b10",b10,b10,"auth-b10"),
        ("auto",b05,b05,"auth-b05-demo"),("auth-b05-demo",b05,b05,"auth-b05-demo"),
        ("catalog-b09-prefix",b05,b09,"catalog-b09-prefix"),
        ("auto",cron,cron,"auth-cron"),("auth-cron",cron,cron,"auth-cron"),
        ("catalog-b09-prefix",cron,b09,"catalog-b09-prefix"),
        ("auto",b11,b11,"auth-b11"),("auth-b11",b11,b11,"auth-b11"),("catalog-b09-prefix",b11,b09,"catalog-b09-prefix"),
        ("auto",b14,b14,"auth-b14"),("auth-b14",b14,b14,"auth-b14"),("catalog-b09-prefix",b14,b09,"catalog-b09-prefix"),
    ):
        if validate_test_lineage(stage,versions,history,b09)!=expected:
            raise RuntimeError("Local Auth dispatch regression")
    for stage,versions,history in (
        ("auto",b10,b09),("all",b10,b10),("auth-b10",b10,b09),
        ("catalog-b09-prefix",b10,b10),("auto",b10,b10[:-1]),
        ("auto",b05,b10),("auto",b05,b09),("all",b05,b05),("auth-b10",b05,b10),
        ("auth-b05-demo",b05,b10),("catalog-b09-prefix",b05,b05),
        ("auto",cron,b05),("auto",cron,b09),("all",cron,cron),("auth-b05-demo",cron,b05),
        ("auth-cron",cron,b05),("catalog-b09-prefix",cron,cron),
        ("auto",b11,cron),("auth-b11",b11,cron),("auth-cron",b11,cron),("all",b11,b11),("auto",b11,b09),("catalog-b09-prefix",b11,b11),
        ("auto",b14,b11),("auth-b14",b14,b11),("auth-b11",b14,b11),("all",b14,b14),("auto",b14,b09),("catalog-b09-prefix",b14,b14),
    ):
        try:
            validate_test_lineage(stage,versions,history,b09)
        except RuntimeError:
            pass
        else:
            raise RuntimeError("Unexpected local Auth lineage accepted")


def main(stage="auto"):
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
      not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    f.require(sql("select not restricted from private.demo_auth_policy where singleton;")=="t","Local seed must explicitly relax policy")
    verifier_path=Path(__file__).resolve().parents[1]/"scripts"/"apply-supabase-demo.py"
    verification_spec=importlib.util.spec_from_file_location("demo_apply_verification",verifier_path)
    verifier=importlib.util.module_from_spec(verification_spec);verification_spec.loader.exec_module(verifier)
    _,versions=verifier.pre.local_migrations(verifier.pre.ROOT)
    history=json.loads(sql("select coalesce(json_agg(version::text order by version),'[]'::json)::text from supabase_migrations.schema_migrations;"))
    verify_test_lineage_dispatch(verifier.B09_VERSIONS)
    stage=validate_test_lineage(stage,versions,history,verifier.B09_VERSIONS)
    tier=verifier.schema_tier(history)
    expected_tiers={"auth-b10":"B10","auth-b05-demo":"B05_DEMO","auth-cron":"CRON","auth-b11":"B11","auth-b14":"B14","catalog-b09-prefix":"B09"}
    if stage in expected_tiers and tier!=expected_tiers[stage]:
        raise RuntimeError("Unexpected hosted verifier lineage")
    # Create confirmed guardian under local fixture mode, then verify its
    # existing credentials still work in restricted mode.
    email="demo-hook-"+secrets.token_hex(8)+"@example.com"
    password=secrets.token_urlsafe(24)+"aA1!"
    code,body=f.request(f.API+"/auth/v1/signup",{"email":email,"password":password})
    f.require(code==200 and isinstance(body,dict) and not body.get("access_token"),"Local guardian signup")
    f.confirm_mail(email)
    code,body=f.request(f.API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
    f.require(code==200 and isinstance(body,dict) and body.get("access_token"),"Local guardian confirmed login")
    adult=body["access_token"]; family,_=f.create_family(adult,"Demo-Hook");child=f.create_child(adult,family,"Demo-Hook")
    f.create_child(adult,family,"Demo-Hook-Sibling")
    f.require(sql("select origin from private.demo_auth_origins where auth_user_id='"+uid(adult)+"'::uuid;")=="guardian","Real Auth hook origin missing")
    # Earlier integration cases must have consumed/revoked their pairing codes.
    f.require(sql("select not exists(select 1 from private.child_pairing_codes where consumed_at is null and revoked_at is null and expires_at>clock_timestamp());")=="t","Unexpected live fixture code")
    try:
        sql("update private.demo_auth_policy set restricted=true,anonymous_limit=30,anonymous_window=interval '10 minutes' where singleton;")
        # Run the exact hosted verifier against this disposable local DB.
        # No provider API/network call: only its SQL and result validator.
        from unittest.mock import patch
        def local_management(token,path,status,body):
            f.require(token=="local-fixture" and path=="/database/query" and status==201
                and body.get("read_only") is True and set(body)=={"query","read_only"},
                "Unexpected provider verifier request")
            return [json.loads(sql("begin read only; select row_to_json(q)::text from ("+body["query"]+") q; rollback;"))]
        tier=verifier.schema_tier(history)
        with patch.object(verifier,"management",side_effect=local_management) as local_api:
            verifier.verify_schema("local-fixture",history)
            f.require(local_api.call_count==2,"Exact verifier schema and inventory queries must both run")
        print("Actual disposable DB: remote schema/owner/proconfig/grants, restricted policy and aggregate inventory verifier PASS; tier="+tier)
        if tier=="B09":
            # Each negative case is one local transaction and is fully rolled
            # back. The same exact remote SQL must detect actual catalog drift.
            mutations=(
                ("grant select on public.task_groups to authenticated;", "b09_rpc_tables_protected"),
                ("grant select on private.task_overlap_preferences to authenticated;", "b09_private_tables_protected"),
                ("grant execute on function public.get_my_choices() to anon;", "b09_authenticated_rpcs_restricted"),
                ("grant execute on function private.materialize_group_item(uuid,uuid,integer) to authenticated;", "b09_private_rpcs_restricted"),
                ("alter table public.tasks alter column group_only set default true;", "b09_columns_present"),
                ("alter table public.task_occurrences drop constraint task_occurrence_group_item_fk;", "b09_keys_present"),
                ("alter table public.task_occurrences drop constraint task_occurrence_origin; alter table public.task_occurrences add constraint task_occurrence_origin check(true);", "b09_constraints_present"),
                ("drop index public.task_occurrence_group_date_idx;", "b09_indexes_present"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact B09 verifier failed to detect local schema drift")
            # Re-read after rollback to prove no fixture schema/policy change.
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"B09 post-rollback schema and inventory verification missing")
            print("Actual disposable B09: exact hosted verifier, eight real catalog-drift denials and rollback recovery PASS")
        if tier in ("B10","B05_DEMO","CRON","B11","B14"):
            mutations=(
                ("grant update on public.points_wallets to authenticated;", "b10_tables_protected"),
                ("alter policy points_wallet_scope on public.points_wallets using(true);", "b10_policies_scoped"),
                ("grant execute on function public.approve_task_attempt(uuid,uuid) to anon;", "b10_authenticated_rpcs_restricted"),
                ("grant execute on function private.credit_completed_occurrence(uuid) to authenticated;", "b10_private_rpcs_restricted"),
                ("alter table public.task_occurrences alter column attempt_number set default 2;", "b10_columns_present"),
                ("alter table public.task_approvals drop constraint task_approvals_occurrence_id_attempt_id_fkey;", "b10_keys_present"),
                ("alter table public.points_wallets drop constraint points_wallets_balance_check;", "b10_constraints_present"),
                ("drop index public.task_return_once_per_attempt;", "b10_indexes_present"),
                ("drop index public.points_history_child_date; create index points_history_child_date on public.points_history_entries(child_profile_id,created_at,id);", "b10_indexes_present"),
                ("alter table public.task_occurrences disable trigger record_attempt_submission;", "b10_triggers_present"),
                ("alter table public.profiles disable trigger profiles_visible_display_name;", "b10_triggers_present"),
                ("grant execute on function private.profile_name_trim(text) to authenticated;", "b10_private_rpcs_restricted"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact B10 verifier failed to detect local schema drift")
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"B10 post-rollback schema and inventory verification missing")
            print("Actual disposable B10: exact hosted verifier, twelve real catalog-drift denials and rollback recovery PASS")
        if tier in ("B05_DEMO","CRON","B11","B14"):
            actor_id=uid(adult)
            mutations=(
                ("grant select on private.demo_invitation_accounts to service_role;", "b05_demo_invite_accounts_protected"),
                ("alter table private.demo_invitation_accounts disable row level security;", "b05_demo_invite_accounts_protected"),
                ("alter table private.demo_invitation_accounts drop constraint demo_invitation_accounts_auth_user_id_fkey;", "b05_demo_invite_accounts_protected"),
                ("alter function public.issue_guardian_invitation(uuid,uuid,text,uuid) set search_path=public;", "b05_demo_invite_issue_contract"),
                ("""create or replace function public.issue_guardian_invitation(p_actor_auth_id uuid,p_family_id uuid,p_email text,p_invitation_id uuid default null)
                   returns jsonb language plpgsql security definer set search_path='' as $fixture$ begin return private.err('forbidden'); end $fixture$;""",
                 "b05_demo_invite_issue_contract"),
                ("drop index private.family_invitation_audit_demo_window_idx;", "b05_demo_invite_audit_index"),
                ("insert into private.demo_invitation_accounts(auth_user_id) values('"+actor_id+"'::uuid); "
                 "update auth.users set email_confirmed_at=null where id='"+actor_id+"'::uuid;", "b05_demo_invite_enrollments_valid"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact B05 demo verifier failed to detect local schema drift")
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"B05 post-rollback schema and inventory verification missing")
            print("Actual disposable B05 demo: exact hosted verifier, seven real catalog-drift denials and rollback recovery PASS")
        if tier in ("CRON","B11","B14"):
            mutations=(
                ("grant select on private.task_generation_schedule to authenticated;", "cron_state_protected"),
                ("grant execute on function private.run_task_generation() to service_role;", "cron_functions_restricted"),
                ("alter table private.task_generation_schedule alter column last_generated set default 2;", "cron_state_shape"),
                ("update private.task_generation_policy set horizon_days=31 where singleton;", "cron_policy_exact"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact Cron verifier failed to detect local schema drift")
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"Cron post-rollback schema and inventory verification missing")
            print("Actual disposable Cron: exact hosted schema verifier, four real drift denials and rollback recovery PASS; activation separate")
        if tier in ("B11","B14"):
            mutations=(
                ("grant select on public.rewards to authenticated;", "b11_reward_tables_protected"),
                ("alter table public.points_history_entries drop constraint points_history_origin_sign_check; alter table public.points_history_entries add constraint points_history_origin_sign_check check(true);", "b11_ledger_shape"),
                ("alter table public.points_history_entries drop constraint points_history_redemption_child_fk;", "b11_reward_keys"),
                ("grant execute on function public.redeem_reward(uuid,uuid,uuid,uuid,text,text) to anon;", "b11_reward_functions_restricted"),
                ("alter function private.guard_reward_ledger_origin() set search_path=public;", "b11_reward_functions_restricted"),
                ("alter table public.points_history_entries disable trigger guard_reward_ledger_origin;", "b11_reward_triggers"),
                ("alter table public.reward_redemptions disable trigger guard_reward_redemption_update;", "b11_reward_triggers"),
                ("drop index public.reward_redemptions_child_date; create index reward_redemptions_child_date on public.reward_redemptions(child_profile_id,redeemed_at,id);", "b11_reward_indexes"),
                ("alter table public.rewards alter column version set default 2;", "b11_reward_columns"),
                ("alter table public.rewards drop constraint rewards_cost_check;", "b11_reward_checks"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact B11 verifier failed to detect local schema drift")
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"B11 post-rollback schema and inventory verification missing")
            print("Actual disposable B11: exact hosted schema verifier, ten real drift denials and rollback recovery PASS")
        if tier=="B14":
            mutations=(
                ("grant select on public.school_events to authenticated;", "b14_school_tables_protected"),
                ("grant select(title) on public.school_events to anon;", "b14_school_tables_protected"),
                ("alter table public.school_events disable row level security;", "b14_school_tables_protected"),
                ("alter table public.school_events drop constraint school_events_created_by_creator_kind_fkey;", "b14_school_keys"),
                ("grant execute on function public.list_school_events(uuid,uuid,date,date,integer,date,uuid) to anon;", "b14_school_functions_restricted"),
                ("alter function private.school_event_scope(uuid) set search_path=public;", "b14_school_functions_restricted"),
                ("alter table public.school_events disable trigger school_event_requires_participants;", "b14_school_triggers"),
                ("alter table public.school_event_participants disable trigger school_event_participants_consistency;", "b14_school_triggers"),
                ("drop index public.school_events_family_date; create index school_events_family_date on public.school_events(family_id,event_date,id);", "b14_school_indexes"),
                ("alter table public.school_events alter column version set default 2;", "b14_school_columns"),
                ("alter table public.school_event_participants alter column child_kind drop expression;", "b14_school_columns"),
                ("alter table public.school_events drop constraint school_events_version_check;", "b14_school_checks"),
            )
            query=verifier.schema_query(history)
            expected=verifier.expected_schema(history)
            for mutation,key in mutations:
                result=json.loads(sql("begin; "+mutation+" select row_to_json(q)::text from ("+query+") q; rollback;"))
                f.require(set(result)==set(expected) and result[key] is False,"Exact B14 verifier failed to detect local schema drift")
            with patch.object(verifier,"management",side_effect=local_management) as local_api:
                verifier.verify_schema("local-fixture",history)
                f.require(local_api.call_count==2,"B14 post-rollback schema and inventory verification missing")
            print("Actual disposable B14: exact hosted schema verifier, twelve drift denials and rollback recovery PASS")
        if stage=="catalog-b09-prefix":
            return
        sql("update private.demo_auth_policy set restricted=true,anonymous_limit=(select count(*)::int+2 from private.demo_auth_origins where origin='anonymous' and registered_at>clock_timestamp()-interval '10 minutes') where singleton;")
        code,body=f.request(f.API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
        f.require(code==200 and isinstance(body,dict) and body.get("access_token"),"Existing guardian login regressed")
        adult=body["access_token"]
        f.require(f.ok(adult,"access_context")["kind"]=="guardian","Existing guardian access regressed")
        signup_denied({"email":"demo-denied-"+secrets.token_hex(8)+"@example.com","password":secrets.token_urlsafe(24)+"aA1!","data":{"is_anonymous":True}},403,"Registration restricted")
        signup_denied({"data":{}},403,"Registration restricted")
        live=f.ok(adult,"generate_pairing_code",{"p_child_id":child})
        first=f.anonymous()
        # Two actual GoTrue requests contend for the last global admission.
        # Barrier synchronizes clients; exact marker delta checks serialization.
        marker_count=lambda: int(sql("select count(*) from private.demo_auth_origins where origin='anonymous';"))
        before=marker_count()
        barrier=Barrier(2)
        def contender():
            barrier.wait(timeout=10)
            return f.request(f.API+"/auth/v1/signup",{"data":{}})
        with ThreadPoolExecutor(max_workers=2) as executor:
            outcomes=list(executor.map(lambda _: contender(),range(2)))
        f.require(sorted(result[0] for result in outcomes)==[200,429],"Last admission must have exactly one winner")
        allowed=next(body for status,body in outcomes if status==200)
        denied=next(body for status,body in outcomes if status==429)
        f.require(isinstance(allowed,dict) and allowed.get("access_token") and allowed.get("user",{}).get("is_anonymous")
            and isinstance(denied,dict) and "Registration temporarily limited" in json.dumps(denied)
            and marker_count()==before+1,"Concurrent admission marker or hook limit mismatch")
        second=allowed["access_token"]
        print("Real concurrent GoTrue last-slot admission: exactly one success, one hook 429 and one origin marker PASS")
        f.require(sql("select origin from private.demo_auth_origins where auth_user_id='"+uid(first)+"'::uuid;")=="anonymous","Real anonymous origin missing")
        f.require(f.ok(first,"access_context")=={"kind":"unpaired-child"} and f.read(first,"profiles")==[],"Before pairing data leak")
        code,user=f.request(f.API+"/auth/v1/user",token=first)
        f.require(code==200 and isinstance(user,dict) and live["code"] not in json.dumps(user.get("user_metadata",{})),"Pairing code present in Auth metadata")
        signup_denied({"data":{}},429,"Registration temporarily limited")
        f.expect_error(first,"pair_child_device",{"p_code":"incorrect"},"invalid_code")
        f.require(f.ok(first,"pair_child_device",{"p_code":live["code"]})["profile"]["id"]==child,"Real authorized pairing fails")
        f.expect_error(second,"pair_child_device",{"p_code":live["code"]},"invalid_code")
        f.require(f.read(second,"profiles")==[],"Reused code bound another device")
        f.require(f.read(first,"profiles")==[{"id":child}],"Paired anonymous RLS before conversion")
        # Simulate GoTrue's supported conversion state in the disposable DB,
        # preserving UID. Exercise the actual Data API and existing JWT
        # before/after, proving authorization uses live origin and link.
        for token in (first,second):
            identity=uid(token)
            sql("update auth.users set is_anonymous=false,email='converted-"+identity+"@example.com',email_confirmed_at=now() where id='"+identity+"'::uuid;")
            f.expect_error(token,"create_family",{"p_name":"Unauthorized","p_guardian_name":"Unauthorized","p_timezone":"UTC"},"unauthorized")
        f.require(f.ok(first,"access_context")["profile"]["id"]==child and f.read(first,"profiles")==[{"id":child}],"Converted paired identity lost own RLS")
        f.require(f.ok(second,"access_context")=={"kind":"unpaired-child"} and f.read(second,"profiles")==[] and f.read(second,"families")==[],"Converted unpaired identity acquired data")
        devices=f.ok(adult,"list_child_devices",{"p_child_id":child})
        f.require(len(devices)==1,"Unexpected converted device count")
        f.ok(adult,"revoke_profile_access",{"p_access_id":devices[0]["id"]})
        f.require(f.ok(first,"access_context")=={"kind":"revoked"} and f.read(first,"profiles")==[] and f.read(first,"families")==[],"Converted device retained data after revocation")
        f.expect_error(first,"pair_child_device",{"p_code":live["code"]},"invalid_state")
        print("Converted-origin child: actual HTTP/RLS own profile preserved, unpaired/revoked isolated, guardian denied PASS")
        expired=f.ok(adult,"generate_pairing_code",{"p_child_id":child})
        safe_id=str(uuid.UUID(expired["id"]))
        sql("update private.child_pairing_codes set created_at=clock_timestamp()-interval '20 minutes',expires_at=clock_timestamp()-interval '1 minute' where id='"+safe_id+"'::uuid;")
        f.expect_error(second,"pair_child_device",{"p_code":expired["code"]},"invalid_code")
        signup_denied({"data":{}},403,"Registration restricted")
        print("Real GoTrue hook: existing guardian login, adult spoof/no code denial, anonymous origin, global admission cap, one-time/invalid/expired pairing and pre-pair RLS: PASS")
    finally:
        sql("update private.demo_auth_policy set restricted=false,anonymous_limit=30 where singleton;")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--stage", choices=("auto","all","catalog-b09-prefix","auth-b10","auth-b05-demo","auth-cron","auth-b11","auth-b14"), default="auto",
        help="auto: exact hosted-supported local lineage uses its catalog and Auth stage; B09 prefix must be explicit")
    main(parser.parse_args().stage)
