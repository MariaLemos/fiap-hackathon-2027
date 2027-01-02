#!/usr/bin/env python3
"""CI/UI fixture helper. JSON stdin/stdout, local Supabase + Mailpit only.
No real credentials, no raw exception or token logging; only issue returns
a single disposable pairing code, which caller must capture without echo.
"""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import fixture_calendar as calendar

fixture_path=Path(__file__).resolve().with_name("check-family-access.py")
spec=importlib.util.spec_from_file_location("local_family_fixture",fixture_path)
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

def require(condition):
    if not condition:
        raise RuntimeError("local fixture action rejected")

def label(value, maximum=100):
    require(isinstance(value,str) and 1<=len(value.strip())<=maximum)
    return value.strip()

def login(email,password):
    code,result=fixture.request(fixture.API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
    require(code==200 and isinstance(result,dict) and result.get("access_token"))
    return result["access_token"]

def find_child(token,name):
    context=fixture.ok(token,"access_context")
    require(context.get("kind")=="guardian")
    matches=[child for family in context["families"] for child in family["children"] if child["displayName"]==name]
    require(len(matches)==1)
    return matches[0]["id"]

def server_epoch():
    value=subprocess.check_output(["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],
        input="select floor(extract(epoch from clock_timestamp()))::bigint;\n",text=True,stderr=subprocess.DEVNULL,timeout=15).strip()
    require(re.fullmatch(r"[0-9]{1,12}",value))
    return int(value)

def check_calendar(token, child_name, manifest):
    calendar.validate(manifest)
    context=fixture.ok(token,"access_context")
    require(context.get("kind")=="guardian" and len(context["families"])==1)
    family=context["families"][0]
    if family["timezone"]!=manifest["timezone"]:
        raise calendar.CalendarError("fixture_calendar_mismatch")
    matches=[child for child in family["children"] if child["displayName"]==child_name]
    require(len(matches)==1)
    actual=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":matches[0]["id"]})
    return calendar.verify(manifest,server_epoch(),actual)

def main():
    require(os.environ.get("GITHUB_ACTIONS")=="true" or os.environ.get("CRESCEDIA_B04_LOCAL_FIXTURE")=="1")
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
      not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists())
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    require((status.get("API_URL") or status.get("api_url")) in (fixture.API,"http://localhost:54321"))
    fixture.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    require(isinstance(fixture.KEY,str) and fixture.KEY and not fixture.KEY.startswith("sb_secret_"))
    raw=sys.stdin.read(16385)
    require(len(raw)<=16384)
    payload=json.loads(raw)
    require(isinstance(payload,dict))
    if payload.get("action")=="pair":
        require(set(payload)=={"action","code","deviceLabel"})
        code=payload.get("code")
        require(isinstance(code,str) and re.fullmatch(r"[0-9]{8}",code))
        device_label=label(payload["deviceLabel"],80)
        token=fixture.anonymous()
        ctx=fixture.ok(token,"pair_child_device",{"p_code":code,"p_device_label":device_label})
        require(ctx.get("kind")=="child")
        return {"ok":True,"childId":ctx["profile"]["id"]}
    email=payload.get("email")
    require(isinstance(email,str) and re.fullmatch(r"b04-ui-[a-z0-9-]{1,80}@example\.com",email))
    action=payload.get("action")
    if action=="confirm":
        require(set(payload)=={"action","email"})
        fixture.confirm_mail(email)
        return {"ok":True}
    password=payload.get("password")
    require(isinstance(password,str) and 8<=len(password)<=128 and "\n" not in password and "\r" not in password)
    if action=="calendar-check":
        require(set(payload)=={"action","email","password","childName","calendar"} and calendar.stable_email(email))
        return {"ok":True,"calendar":check_calendar(login(email,password),label(payload["childName"]),payload["calendar"])}
    if action=="prepare":
        keys={"action","email","password","familyName","guardianName","children"}
        require(set(payload)==keys or (set(payload)==keys|{"stableCalendar"} and
            payload["stableCalendar"] is True and calendar.stable_email(email)))
        family_name=label(payload["familyName"])
        guardian_name=label(payload["guardianName"])
        children=payload["children"]
        require(isinstance(children,list) and 1<=len(children)<=5)
        names=[label(value) for value in children]
        require(len(set(names))==len(names))
        code,signup=fixture.request(fixture.API+"/auth/v1/signup",{"email":email,"password":password})
        require(code==200 and isinstance(signup,dict) and not signup.get("access_token"))
        fixture.confirm_mail(email)
        token=login(email,password)
        pinned=calendar.select(server_epoch()) if payload.get("stableCalendar") else None
        ctx=fixture.ok(token,"create_family",{"p_name":family_name,"p_guardian_name":guardian_name,"p_timezone":pinned["timezone"] if pinned else "America/Sao_Paulo"})
        require(ctx["kind"]=="guardian" and len(ctx["families"])==1)
        family_id=ctx["families"][0]["id"]
        summaries=[fixture.ok(token,"create_child",{"p_family_id":family_id,"p_display_name":name}) for name in names]
        result={"ok":True,"familyId":family_id,"children":summaries}
        if pinned:
            result["calendar"]=check_calendar(token,names[0],pinned)
        return result
    if action=="issue":
        require(set(payload)=={"action","email","password","childName"})
        token=login(email,password)
        child=find_child(token,label(payload["childName"]))
        code=fixture.ok(token,"generate_pairing_code",{"p_child_id":child})
        return {"ok":True,"code":code["code"],"childId":child}
    if action=="revoke":
        require(set(payload)=={"action","email","password","childName","deviceLabel"})
        token=login(email,password)
        child=find_child(token,label(payload["childName"]))
        device_label=label(payload["deviceLabel"],80)
        devices=fixture.ok(token,"list_child_devices",{"p_child_id":child})
        matches=[d for d in devices if d.get("label")==device_label and d.get("revokedAt") is None]
        require(len(matches)==1)
        fixture.ok(token,"revoke_profile_access",{"p_access_id":matches[0]["id"]})
        return {"ok":True}
    raise RuntimeError("local fixture action rejected")

if __name__=="__main__":
    try:
        print(json.dumps(main(),ensure_ascii=False))
    except calendar.CalendarError as error:
        code=str(error)
        print(json.dumps({"ok":False,"error":code if code in calendar.ERRORS else "fixture_calendar_invalid"}))
        sys.exit(1)
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_operation_failed"}))
        sys.exit(1)

