#!/usr/bin/env python3
"""Disposable local Auth hook integration. Never log auth IDs, codes or secrets."""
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

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
      not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and f.KEY and not f.KEY.startswith("sb_secret_"),"Local public key unavailable")
    f.require(sql("select not restricted from private.demo_auth_policy where singleton;")=="t","Local seed must explicitly relax policy")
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
        verifier_path=Path(__file__).resolve().parents[1]/"scripts"/"apply-supabase-demo.py"
        verification_spec=importlib.util.spec_from_file_location("demo_apply_verification",verifier_path)
        verifier=importlib.util.module_from_spec(verification_spec);verification_spec.loader.exec_module(verifier)
        def local_management(token,path,status,body):
            f.require(token=="local-fixture" and path=="/database/query" and status==201
                and body.get("read_only") is True and set(body)=={"query","read_only"},
                "Unexpected provider verifier request")
            return [json.loads(sql("begin read only; select row_to_json(q)::text from ("+body["query"]+") q; rollback;"))]
        # Use actual applied local migration history, not a guessed branch/version.
        _,versions=verifier.pre.local_migrations(verifier.pre.ROOT)
        history=json.loads(sql("select coalesce(json_agg(version::text order by version),'[]'::json)::text from supabase_migrations.schema_migrations;"))
        f.require(history==versions,"Disposable migration history differs from exact checkout")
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
    main()
