#!/usr/bin/env python3
"""Create only B10 UI fixtures via authorized local guardian RPCs. No token output."""
import importlib.util
from datetime import date, timedelta
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
spec=importlib.util.spec_from_file_location("b10_local_fixture",Path(__file__).resolve().with_name("check-family-access.py"))
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

def main():
    fixture.require(os.environ.get("GITHUB_ACTIONS")=="true" or os.environ.get("CRESCEDIA_B04_LOCAL_FIXTURE")=="1","local fixture only")
    fixture.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
        not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"remote prohibited")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    fixture.require((status.get("API_URL") or status.get("api_url")) in (fixture.API,"http://localhost:54321"),"local URL required")
    fixture.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    fixture.require(isinstance(fixture.KEY,str) and fixture.KEY and not fixture.KEY.startswith("sb_secret_"),"public local key required")
    raw=sys.stdin.read(4097)
    fixture.require(len(raw)<=4096,"fixture input too large")
    payload=json.loads(raw)
    allowed_keys={"email","password","childA","childB"}
    fixture.require(isinstance(payload,dict) and (set(payload)==allowed_keys or
        set(payload)==(allowed_keys|{"pastGuardianDay"}) and payload["pastGuardianDay"] is True),"fixture keys")
    past_guardian=payload.get("pastGuardianDay",False)
    fixture.require(isinstance(payload["email"],str) and re.fullmatch(r"b04-ui-[a-z0-9-]+@example\.com",payload["email"]), "synthetic guardian email")
    fixture.require(isinstance(payload["password"],str) and 8<=len(payload["password"])<=128,"synthetic password")
    fixture.require(all(isinstance(payload[key],str) and 1<=len(payload[key])<=100 for key in ("childA","childB")) and payload["childA"]!=payload["childB"],"child labels")
    code,login=fixture.request(fixture.API+"/auth/v1/token?grant_type=password",{"email":payload["email"],"password":payload["password"]})
    fixture.require(code==200 and login.get("access_token"),"fixture guardian login")
    token=login["access_token"]
    ctx=fixture.ok(token,"access_context")
    fixture.require(ctx["kind"]=="guardian" and len(ctx["families"])==1,"one synthetic family required")
    family=ctx["families"][0]
    def child(name):
        matches=[c["id"] for c in family["children"] if c["displayName"]==name]
        fixture.require(len(matches)==1,"fixture child selection failed")
        return matches[0]
    a,b=child(payload["childA"]),child(payload["childB"])
    initial_week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})
    today=initial_week["localDate"]
    fixture.require(isinstance(today,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",today),"server local date")
    scheduled_day=date.fromisoformat(today)
    scheduled_week=(scheduled_day-timedelta(days=scheduled_day.weekday())).isoformat()
    fixture.require(initial_week["weekStart"]==scheduled_week,"server fixture week mismatch")
    definitions=fixture.ok(token,"list_task_definitions",{"p_family_id":family["id"]})
    wanted=[("Leitura autônoma",a,"morning","self",3,[{"instruction":"Ler uma página","durationMinutes":1}]),
        ("Organizar materiais",a,"afternoon","guardian",5,[{"instruction":"Conferir os materiais","durationMinutes":1}]),
        ("Leitura em grupo",a,"afternoon","guardian",2,[]),
        ("Revisão sem pontos",a,"evening","guardian",0,[]),
        ("Guardar mochila",a,"evening","guardian",7,[]),
        ("Rotina do irmão",b,"evening","self",11,[])]
    fixture.require(not any(t["title"] in {x[0] for x in wanted} for t in definitions),"fixture already exists")
    for title,child_id,period,mode,points,task_steps in wanted:
        draft={"title":title,"description":None,"category":"routine","iconKey":"book","durationMinutes":2,"points":points,
            "confirmationMode":mode,"recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,
            "scheduledTime":None,"dayPeriod":period,"childIds":[child_id],"steps":task_steps}
        result=fixture.ok(token,"save_task_definition",{"p_family_id":family["id"],"p_task_id":None,"p_input":draft})
        fixture.require(result["title"]==title and result["steps"]==task_steps and result["points"]==points and result["confirmationMode"]==mode,"actual saved fixture required")
    def occurrence(child_id,title):
        week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":child_id,"p_week_start":scheduled_week})
        matches=[o for o in week["occurrences"] if o["scheduledDate"]==today and o["title"]==title and o["status"]=="pending"]
        fixture.require(len(matches)==1,"actual snapshot fixture required")
        return str(uuid.UUID(matches[0]["id"]))
    first=occurrence(a,"Leitura autônoma")
    approval=occurrence(a,"Organizar materiais")
    direct=occurrence(a,"Guardar mochila")
    other=occurrence(b,"Rotina do irmão")
    batch=occurrence(a,"Leitura em grupo")
    batch_zero=occurrence(a,"Revisão sem pontos")
    fixture.require(len({first,approval,direct,other,batch,batch_zero})==6,"distinct child occurrences required")
    extras={}
    expected_a={"Leitura autônoma","Organizar materiais","Guardar mochila","Leitura em grupo","Revisão sem pontos"}
    if past_guardian:
        # Only this synthetic local occurrence is backdated before any execution,
        # simulating an earlier scheduled date without changing product logic.
        # The date is never restored/rewritten during return, retry or approval.
        original_day=date.fromisoformat(today)
        prior_day=original_day-timedelta(days=1)
        prior=prior_day.isoformat()
        prior_week=(prior_day-timedelta(days=prior_day.weekday())).isoformat()
        current_week=(original_day-timedelta(days=original_day.weekday())).isoformat()
        target=str(uuid.UUID(approval));owner=str(uuid.UUID(a))
        sql=("update public.task_occurrences set scheduled_date='" + prior + "'::date "
             "where id='" + target + "'::uuid and child_profile_id='" + owner + "'::uuid "
             "and scheduled_date='" + today + "'::date and status='pending' returning scheduled_date::text;")
        moved=subprocess.check_output(["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"],input=sql,text=True,stderr=subprocess.DEVNULL,timeout=15).strip()
        fixture.require(moved==prior,"synthetic prior occurrence date")
        prior_snapshot=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a,"p_week_start":prior_week})
        matching=[o for o in prior_snapshot["occurrences"] if o["id"]==approval]
        fixture.require(len(matching)==1 and matching[0]["scheduledDate"]==prior and matching[0]["status"]=="pending","prior occurrence snapshot")
        expected_a.remove("Organizar materiais")
        extras={"priorDate":prior,"priorWeekStart":prior_week,"currentWeekStart":current_week}
    for child_id,expected in ((a,expected_a),(b,{"Rotina do irmão"})):
        week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":child_id,"p_week_start":scheduled_week})
        fixture.require({o["title"] for o in week["occurrences"] if o["scheduledDate"]==today}==expected,"fixture isolation required")
        wallet=fixture.ok(token,"get_points_wallet",{"p_child_id":child_id})
        fixture.require(wallet=={"childId":child_id,"balance":"0"},"initial wallet not empty")
    fixture.expect_error(token,"get_my_task",{"p_occurrence_id":first},"forbidden")
    return {"ok":True,"selfId":first,"guardianId":approval,"directId":direct,"otherId":other,"batchId":batch,"batchZeroId":batch_zero,"scheduledDate":today,"scheduledWeekStart":scheduled_week,**extras}
if __name__=="__main__":
    try: print(json.dumps(main()))
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
