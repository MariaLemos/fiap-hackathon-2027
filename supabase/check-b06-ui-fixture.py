#!/usr/bin/env python3
"""Verify actual Mobile UI-created task using a separate local guardian Auth session."""
import datetime
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys

spec=importlib.util.spec_from_file_location("fixture",Path(__file__).resolve().with_name("check-family-access.py"))
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

def main():
    fixture.require(os.environ.get("GITHUB_ACTIONS")=="true" or os.environ.get("CRESCEDIA_B04_LOCAL_FIXTURE")=="1","local fixture only")
    fixture.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
        not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"local-only guard")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    fixture.require((status.get("API_URL") or status.get("api_url")) in (fixture.API,"http://localhost:54321"),"local URL required")
    fixture.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    fixture.require(isinstance(fixture.KEY,str) and fixture.KEY and not fixture.KEY.startswith("sb_secret_"),"public local key required")
    payload=json.loads(sys.stdin.read(4096))
    fixture.require(set(payload)=={"email","password"} and re.fullmatch(r"b04-ui-android-[a-z0-9-]+@example\.com",payload["email"]),"synthetic fixture required")
    code,login=fixture.request(fixture.API+"/auth/v1/token?grant_type=password",payload)
    fixture.require(code==200 and login.get("access_token"),"fixture guardian login")
    token=login["access_token"]
    context=fixture.ok(token,"access_context")
    fixture.require(context["kind"]=="guardian" and len(context["families"])==1,"guardian family context")
    family=context["families"][0]
    children={c["id"] for c in family["children"]}
    tasks=fixture.read(token,"tasks","select=id,title,category,icon_key,duration_minutes,points,confirmation_mode,recurrence,weekdays,scheduled_time,archived_at&family_id=eq."+family["id"])
    fixture.require(len(tasks)==1,"expected one actual UI-created task")
    t=tasks[0]
    fixture.require(t["title"]=="Rotina revisada" and t["archived_at"] and t["category"]=="school" and t["icon_key"]=="book"
        and t["duration_minutes"]==10 and t["points"]==10 and t["confirmation_mode"]=="self" and t["recurrence"]=="weekly"
        and t["weekdays"]==[1,3] and t["scheduled_time"].startswith("07:30"),"persisted edited definition fields")
    assignments=fixture.read(token,"task_assignments","select=child_profile_id,archived_at&task_id=eq."+t["id"])
    fixture.require(len(assignments)==2 and {a["child_profile_id"] for a in assignments}==children and all(a["archived_at"] for a in assignments),"two assigned children, archived")
    occurrences=fixture.read(token,"task_occurrences","select=id,child_profile_id,scheduled_date,title,points,status,started_at,submitted_at,confirmed_at&task_id=eq."+t["id"])
    fixture.require(bool(occurrences) and {o["child_profile_id"] for o in occurrences}==children,"materialized both children")
    fixture.require(len({(o["child_profile_id"],o["scheduled_date"]) for o in occurrences})==len(occurrences),"unique opportunities")
    fixture.require(all(datetime.date.fromisoformat(o["scheduled_date"]).isoweekday() in (1,3) and o["title"]=="Rotina revisada"
        and o["points"]==10 and o["status"]=="cancelled" and not any(o[k] for k in ("started_at","submitted_at","confirmed_at")) for o in occurrences),"eligible weekly future snapshots reconciled and cancelled, no completion")
    steps=fixture.read(token,"task_occurrence_steps","select=occurrence_id,instruction,duration_minutes,done_at")
    matching=[s for s in steps if s["occurrence_id"] in {o["id"] for o in occurrences}]
    fixture.require(len(matching)==len(occurrences) and all(s["instruction"]=="Separar mochila" and s["duration_minutes"]==5 and s["done_at"] is None for s in matching),"independent uncompleted step snapshots")
    print("B06 Android UI persisted definition, two assignments, weekly occurrence snapshots, edit and archive: PASS",len(occurrences),"occurrences")

if __name__=="__main__":
    try:
        main()
    except Exception:
        print("B06 Android local verification failed",file=sys.stderr)
        sys.exit(1)
