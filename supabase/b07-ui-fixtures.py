#!/usr/bin/env python3
"""Create only B07 UI fixtures via authorized local guardian RPCs. No token output."""
from datetime import date, timedelta
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import uuid
spec=importlib.util.spec_from_file_location("b07_local_fixture",Path(__file__).resolve().with_name("check-family-access.py"))
fixture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)

class FixtureDateRollover(RuntimeError):
    pass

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
        set(payload)==(allowed_keys|{"twoDayWindow"}) and payload["twoDayWindow"] is True),"fixture keys")
    two_day_window=payload.get("twoDayWindow",False)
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
    first_day=date.fromisoformat(today)
    fixture.require(first_day.isoformat()==today and initial_week["weekStart"]==(first_day-timedelta(days=first_day.weekday())).isoformat(),"server fixture week mismatch")
    days=[first_day,first_day+timedelta(days=1)] if two_day_window else [first_day]
    final_day=days[-1].isoformat()
    def require_same_setup_day():
        observed=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})["localDate"]
        fixture.require(isinstance(observed,str) and date.fromisoformat(observed).isoformat()==observed,"server local date")
        if observed!=today:
            raise FixtureDateRollover()
    definitions=fixture.ok(token,"list_task_definitions",{"p_family_id":family["id"]})
    wanted=[("Leitura da manhã",a,"08:00",None,"book"),("Organizar mochila",a,None,"afternoon","star"),("Rotina do irmão",b,None,"evening","home")]
    fixture.require(not any(t["title"] in {x[0] for x in wanted} for t in definitions),"fixture already exists")
    for title,child_id,at,period,icon in wanted:
        require_same_setup_day()
        draft={"title":title,"description":None,"category":"routine","iconKey":icon,"durationMinutes":5,"points":0,
            "confirmationMode":"self","recurrence":"daily" if two_day_window else "once",
            "startsOn":today,"endsOn":final_day if two_day_window else None,"weekdays":None,
            "scheduledTime":at,"dayPeriod":period,"childIds":[child_id],"steps":[]}
        result=fixture.ok(token,"save_task_definition",{"p_family_id":family["id"],"p_task_id":None,"p_input":draft})
        require_same_setup_day()
        fixture.require(result["title"]==title and result["points"]==0 and result["startsOn"]==today and
            result["recurrence"]==draft["recurrence"] and result["endsOn"]==draft["endsOn"],"actual saved fixture required")
        # The existing guardian-scoped local REST contract also proves no extra
        # rows outside the two tested weeks, no credit-bearing or execution rows.
        task_id=str(uuid.UUID(result["id"]))
        persisted=fixture.read(token,"task_occurrences","select=id,child_profile_id,scheduled_date,title,points,status,started_at,submitted_at,confirmed_at&task_id=eq."+task_id)
        fixture.require(len(persisted)==len(days) and {o["scheduled_date"] for o in persisted}=={day.isoformat() for day in days} and
            all(o["child_profile_id"]==child_id and o["title"]==title and o["points"]==0 and o["status"]=="pending" and
                not any(o[key] for key in ("started_at","submitted_at","confirmed_at")) for o in persisted),"exact prospective zero-point fixture rows")
    # Android runs real current-day reads for two minutes; a Rio midnight may
    # occur between child selection and the next query. Verify both bounded
    # prospective days through the exact server weeks, including Sunday/Monday.
    # Web keeps its original once-only data and prior-week/weekly-count assertions.
    require_same_setup_day()
    expected={a:{"Leitura da manhã","Organizar mochila"},b:{"Rotina do irmão"}}
    seen_ids=set()
    for child_id, titles in expected.items():
        for week_start in sorted({(day-timedelta(days=day.weekday())).isoformat() for day in days}):
            week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":child_id,"p_week_start":week_start})
            fixture.require(week["weekStart"]==week_start,"actual fixture week required")
            relevant=[day.isoformat() for day in days if (day-timedelta(days=day.weekday())).isoformat()==week_start]
            for scheduled in relevant:
                rows=[o for o in week["occurrences"] if o["scheduledDate"]==scheduled and o["title"] in {x[0] for x in wanted}]
                fixture.require(len(rows)==len(titles) and {o["title"] for o in rows}==titles and
                    all(o["status"]=="pending" and o["id"] not in seen_ids for o in rows) and
                    len({o["id"] for o in rows})==len(rows),"actual snapshot fixture not isolated")
                seen_ids.update(o["id"] for o in rows)
            fixture.require(not any(o["title"] in {x[0] for x in wanted} and o["scheduledDate"] not in relevant for o in week["occurrences"]),
                "fixture generated outside approved dates")
    fixture.require(len(seen_ids)==len(wanted)*len(days),"exact bounded fixture occurrence count")
    require_same_setup_day()
    return {"ok":True}
if __name__=="__main__":
    try: print(json.dumps(main()))
    except FixtureDateRollover:
        print(json.dumps({"ok":False,"error":"local_fixture_date_rollover"}))
        sys.exit(1)
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
