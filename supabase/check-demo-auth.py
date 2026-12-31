#!/usr/bin/env python3
"""Disposable local Auth hook integration. Never log auth IDs, codes or secrets."""
import base64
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
    f.require(sql("select origin from private.demo_auth_origins where auth_user_id='"+uid(adult)+"'::uuid;")=="guardian","Real Auth hook origin missing")
    # Earlier integration cases must have consumed/revoked their pairing codes.
    f.require(sql("select not exists(select 1 from private.child_pairing_codes where consumed_at is null and revoked_at is null and expires_at>clock_timestamp());")=="t","Unexpected live fixture code")
    try:
        sql("update private.demo_auth_policy set restricted=true,anonymous_limit=(select count(*)::int+2 from private.demo_auth_origins where origin='anonymous' and registered_at>clock_timestamp()-interval '10 minutes') where singleton;")
        code,body=f.request(f.API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
        f.require(code==200 and isinstance(body,dict) and body.get("access_token"),"Existing guardian login regressed")
        adult=body["access_token"]
        f.require(f.ok(adult,"access_context")["kind"]=="guardian","Existing guardian access regressed")
        signup_denied({"email":"demo-denied-"+secrets.token_hex(8)+"@example.com","password":secrets.token_urlsafe(24)+"aA1!","data":{"is_anonymous":True}},403,"Registration restricted")
        signup_denied({"data":{}},403,"Registration restricted")
        live=f.ok(adult,"generate_pairing_code",{"p_child_id":child})
        first,second=f.anonymous(),f.anonymous()
        f.require(sql("select origin from private.demo_auth_origins where auth_user_id='"+uid(first)+"'::uuid;")=="anonymous","Real anonymous origin missing")
        f.require(f.ok(first,"access_context")=={"kind":"unpaired-child"} and f.read(first,"profiles")==[],"Before pairing data leak")
        code,user=f.request(f.API+"/auth/v1/user",token=first)
        f.require(code==200 and isinstance(user,dict) and live["code"] not in json.dumps(user.get("user_metadata",{})),"Pairing code present in Auth metadata")
        signup_denied({"data":{}},429,"Registration temporarily limited")
        f.expect_error(first,"pair_child_device",{"p_code":"incorrect"},"invalid_code")
        f.require(f.ok(first,"pair_child_device",{"p_code":live["code"]})["profile"]["id"]==child,"Real authorized pairing fails")
        f.expect_error(second,"pair_child_device",{"p_code":live["code"]},"invalid_code")
        f.require(f.read(second,"profiles")==[],"Reused code bound another device")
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
