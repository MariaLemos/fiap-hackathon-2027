#!/usr/bin/env python3
"""Create B09 UI-only synthetic groups via local guardian RPCs. No token output."""
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
spec=importlib.util.spec_from_file_location("b09_local_fixture",Path(__file__).resolve().with_name("check-family-access.py"))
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
    fixture.require(isinstance(payload["email"],str) and re.fullmatch(r"b04-ui-[a-z0-9-]+@example\.com",payload["email"]),"synthetic guardian email")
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
    existing=fixture.ok(token,"list_group_task_templates",{"p_family_id":family["id"]})
    wanted=[("Leitura livre","book"),("Desenho livre","star"),("Brincadeira livre","sports"),("Organizar materiais","home"),("Guardar livros","book")]
    fixture.require(not any(t["title"] in {x[0] for x in wanted} for t in existing),"fixture already exists")
    ids=[]
    for title,icon in wanted:
        draft={"title":title,"description":None,"category":"routine","iconKey":icon,"durationMinutes":None,"points":0,"confirmationMode":"guardian","steps":[]}
        result=fixture.ok(token,"save_group_task_template",{"p_family_id":family["id"],"p_task_id":None,"p_input":draft})
        fixture.require(result["title"]==title and result["groupOnly"] is True,"actual model")
        ids.append(result["id"])
    for title,mode,child_id,items,scheduled in [
        ("Escolha de lazer","choose_one",a,ids[:3],"08:00"),("Ordem de organização","reorder",a,ids[3:],"14:00"),
        ("Escolha do irmão","choose_one",b,ids[:3],"19:00")
    ]:
        draft={"title":title,"mode":mode,"recurrence":"once","startsOn":today,"endsOn":None,"weekdays":None,"scheduledTime":scheduled,
            "dayPeriod":None,"childIds":[child_id],"itemTaskIds":items}
        result=fixture.ok(token,"save_task_group",{"p_family_id":family["id"],"p_group_id":None,"p_input":draft})
        fixture.require(result["title"]==title and result["childIds"]==[child_id] and result["itemTaskIds"]==items,"actual group")
    ours=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":a})
    theirs=fixture.ok(token,"get_child_week",{"p_family_id":family["id"],"p_child_id":b})
    fixture.require({o["title"] for o in ours["occurrences"] if o["scheduledDate"]==today}=={"Organizar materiais","Guardar livros"} and not theirs["occurrences"],"unselected alternatives never pending")
    return {"ok":True}
if __name__=="__main__":
    try: print(json.dumps(main()))
    except Exception:
        print(json.dumps({"ok":False,"error":"local_fixture_failed"}))
        sys.exit(1)
