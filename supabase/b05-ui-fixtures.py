#!/usr/bin/env python3
"""Synthetic B05 UI capture only; no real address or token logging."""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
spec=importlib.util.spec_from_file_location("b05_local_fixture",Path(__file__).with_name("check-guardian-invites.py"))
fixture=importlib.util.module_from_spec(spec);spec.loader.exec_module(fixture)
def main():
    fixture.f.require(os.environ.get("GITHUB_ACTIONS")=="true" or os.environ.get("CRESCEDIA_B04_LOCAL_FIXTURE")=="1","Local fixture only")
    fixture.f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists(),"Remote prohibited")
    current=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    fixture.f.require((current.get("API_URL") or current.get("api_url")) in (fixture.f.API,"http://localhost:54321"),"Unexpected API target")
    payload=json.loads(sys.stdin.read(8193))
    fixture.f.require(isinstance(payload,dict) and re.fullmatch(r"b04-ui-b05-[a-z0-9-]+@example\.com",payload["email"]),"Synthetic recipient only")
    if payload["action"]=="register":
        fixture.f.require(set(payload)=={"action","email","password"} and isinstance(payload["password"],str) and 8<=len(payload["password"])<=128,"Synthetic registration only")
        fixture.f.KEY=current.get("PUBLISHABLE_KEY") or current.get("ANON_KEY")
        fixture.f.require(isinstance(fixture.f.KEY,str) and not fixture.f.KEY.startswith("sb_secret_"),"No public key")
        code,data=fixture.f.request(fixture.f.API+"/auth/v1/signup",{"email":payload["email"],"password":payload["password"]})
        fixture.f.require(code==200 and not data.get("access_token"),"Signup failed")
        fixture.f.confirm_mail(payload["email"])
        return {"ok":True}
    if payload["action"]=="capture":
        fixture.f.require(set(payload)=={"action","email"},"Capture only")
        token,_=fixture.capture(payload["email"])
        return {"ok":True,"token":token}
    raise RuntimeError("Unsupported action")
if __name__=="__main__":
    try: print(json.dumps(main()))
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
