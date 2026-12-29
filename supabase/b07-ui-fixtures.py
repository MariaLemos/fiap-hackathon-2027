#!/usr/bin/env python3
"""Create only B07 UI fixtures via authorized local guardian RPCs. No token output."""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
spec=importlib.util.spec_from_file_location("b07_local_fixture",Path(__file__).resolve().with_name("check-family-access.py"))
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
    fixture.require(isinstance(payload,dict) and set(payload)=={"email","password","childA","childB"},"fixture keys")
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
    today=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})["localDate"]
    fixture.require(isinstance(today,str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",today),"server local date")
    definitions=fixture.ok(token,"list_task_definitions",{"p_family_id":family["id"]})
    wanted=[("Leitura da manhã",a,"08:00",None,"book"),("Organizar mochila",a,None,"afternoon","star"),("Rotina do irmão",b,None,"evening","home")]
    fixture.require(not any(t["title"] in {x[0] for x in wanted} for t in definitions),"fixture already exists")
    for title,child_id,at,period,icon in wanted:
        draft={"title":title,"description":None,"category":"routine","iconKey":icon,"durationMinutes":5,"points":0,
            "confirmationMode":"self","recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,
            "scheduledTime":at,"dayPeriod":period,"childIds":[child_id],"steps":[]}
        result=fixture.ok(token,"save_task_definition",{"p_family_id":family["id"],"p_task_id":None,"p_input":draft})
        fixture.require(result["title"]==title,"actual saved fixture required")
    a_week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})
    b_week=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":b})
    a_titles={o["title"] for o in a_week["occurrences"] if o["scheduledDate"]==today and o["status"]=="pending"}
    b_titles={o["title"] for o in b_week["occurrences"] if o["scheduledDate"]==today and o["status"]=="pending"}
    fixture.require({"Leitura da manhã","Organizar mochila"}<=a_titles and "Rotina do irmão" not in a_titles and
        "Rotina do irmão" in b_titles and not ({"Leitura da manhã","Organizar mochila"}&b_titles),"actual snapshot fixture not isolated")
    return {"ok":True}
if __name__=="__main__":
    try: print(json.dumps(main()))
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
