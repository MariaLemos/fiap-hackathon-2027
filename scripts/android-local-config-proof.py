#!/usr/bin/env python3
"""Observe local-only public Android configuration; no APK or provider action."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

URL="http://10.0.2.2:54321"
SHA=re.compile("[0-9a-f]{40}")
DIGEST=re.compile("[0-9a-f]{64}")
REPO="MariaLemos/fiap-hackathon-2027"

def need(ok):
    if not ok:raise ValueError("Unverified Android local configuration")
def digest(body):return hashlib.sha256(body).hexdigest()
def canonical(obj):return json.dumps(obj,sort_keys=True,separators=(",",":")).encode()
def local_config(status,env):
    deny=("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL","SUPABASE_SERVICE_ROLE_KEY",
          "SERVICE_ROLE_KEY","VERCEL_TOKEN","BREVO_API_KEY","EXPO_TOKEN",
          "ANDROID_KEYSTORE_PASSWORD","ANDROID_KEY_PASSWORD")
    need(not any(env.get(k) for k in deny))
    need(status.get("API_URL",status.get("api_url")) in ("http://127.0.0.1:54321","http://localhost:54321"))
    key=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    need(isinstance(key,str) and 16<=len(key)<=4096 and key.isascii() and not any(c.isspace() for c in key))
    if key.startswith("sb_publishable_"):
        need(re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+",key))
    else:
        parts=key.split(".")
        need(len(parts)==3 and all(re.fullmatch(r"[A-Za-z0-9_-]+",p) for p in parts))
        # Legacy anon role; local status equality is required, not JWT role alone.
        payload=json.loads(base64.urlsafe_b64decode(parts[1]+"="*((-len(parts[1]))%4)))
        need(isinstance(payload,dict) and payload.get("role")=="anon")
    need(env.get("EXPO_PUBLIC_SUPABASE_URL")==URL and env.get("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY")==key)
    need(env.get("CRESCEDIA_LOCAL_BACKEND_SMOKE")=="1")
    return key,digest(canonical([URL,key]))


def exact_context(env,event,git,linked=False):
    need(env.get("GITHUB_ACTIONS")=="true" and env.get("GITHUB_EVENT_NAME")=="pull_request" and env.get("GITHUB_REPOSITORY")==REPO)
    need(not linked)
    pr=event["pull_request"];number=event["number"]
    need(type(number) is int and number>0 and env.get("GITHUB_REF")==f"refs/pull/{number}/merge")
    need(pr["base"]["ref"]=="main" and pr["base"]["repo"]["full_name"]==REPO and pr["head"]["repo"]["full_name"]==REPO)
    head,base,merge=pr["head"]["sha"],pr["base"]["sha"],env["GITHUB_SHA"]
    need(all(SHA.fullmatch(x) for x in (head,base,merge)))
    need(git("rev-parse","HEAD")==merge and git("rev-list","--parents","-n","1",merge)==f"{merge} {base} {head}")
    tree=git("rev-parse",merge+"^{tree}");need(SHA.fullmatch(tree))
    run,attempt=env["GITHUB_RUN_ID"],env["GITHUB_RUN_ATTEMPT"]
    need(re.fullmatch("[1-9][0-9]*",run) and re.fullmatch("[1-9][0-9]*",attempt))
    return {"head":head,"merge":merge,"tree":tree,"run":run,"attempt":attempt}

def observe(env,event,git,status,linked=False):
    ctx=exact_context(env,event,git,linked)
    _,fp=local_config(status,env)
    return {**ctx,"fingerprint":fp}

def compare(a,b,env,event,git):
    keys={"head","merge","tree","run","attempt","fingerprint"}
    need(set(a)==set(b)==keys and a==b)
    expected=exact_context(env,event,git)
    need(all(a[k]==v for k,v in expected.items()) and DIGEST.fullmatch(a["fingerprint"]))

def real_git(*args):
    return subprocess.check_output(["git",*args],stderr=subprocess.DEVNULL,timeout=10,text=True).strip()

def self_test():
    key="sb_publishable_"+"synthetic"*5
    env={"GITHUB_ACTIONS":"true","GITHUB_EVENT_NAME":"pull_request","GITHUB_REPOSITORY":REPO,
         "GITHUB_REF":"refs/pull/42/merge","GITHUB_SHA":"b"*40,"GITHUB_RUN_ID":"42","GITHUB_RUN_ATTEMPT":"1",
         "EXPO_PUBLIC_SUPABASE_URL":URL,"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":key,"CRESCEDIA_LOCAL_BACKEND_SMOKE":"1"}
    event={"number":42,"pull_request":{"base":{"ref":"main","repo":{"full_name":REPO},"sha":"a"*40},
                                      "head":{"repo":{"full_name":REPO},"sha":"c"*40}}}
    status={"API_URL":"http://127.0.0.1:54321","PUBLISHABLE_KEY":key}
    def git(*args):
        if args==("rev-parse","HEAD"):return "b"*40
        if args==("rev-list","--parents","-n","1","b"*40):return " ".join(x*40 for x in "bac")
        if args==("rev-parse","b"*40+"^{tree}"):return "d"*40
        raise ValueError()
    a=observe(env,event,git,status);compare(a,a,env,event,git)
    def reject(f):
        try:f()
        except (ValueError,TypeError,KeyError):return
        raise AssertionError("Unsafe evidence accepted")
    for k,v in (("head","e"*40),("merge","e"*40),("tree","e"*40),("run","43"),("attempt","2"),("fingerprint","f"*64)):
        reject(lambda:compare(a,{**a,k:v},env,event,git))
        if k!="fingerprint":reject(lambda:compare({**a,k:v},{**a,k:v},env,event,git))
    for changes in ({"GITHUB_EVENT_NAME":"push"},{"GITHUB_REF":"refs/pull/99/merge"},{"SUPABASE_ACCESS_TOKEN":"synthetic"},
                    {"EXPO_PUBLIC_SUPABASE_URL":"https://example.invalid"},{"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":"sb_publishable_wrong"}):
        reject(lambda:observe({**env,**changes},event,git,status))
    reject(lambda:observe(env,event,git,status,linked=True))
    reject(lambda:observe(env,{},git,status))
    for field,changed in (("base",{**event["pull_request"]["base"],"ref":"other"}),
                          ("head",{**event["pull_request"]["head"],"repo":{"full_name":"other/repo"}})):
        bad={**event,"pull_request":{**event["pull_request"],field:changed}}
        reject(lambda:observe(env,bad,git,status))
    reject(lambda:observe(env,event,lambda *args:"e"*40 if args==("rev-parse","HEAD") else git(*args),status))
    reject(lambda:observe(env,event,lambda *args:" ".join(x*40 for x in "bca") if args[:3]==("rev-list","--parents","-n") else git(*args),status))
    reject(lambda:compare([],a,env,event,git))
    reject(lambda:compare({"unexpected":"raw"},a,env,event,git))
    reject(lambda:observe(env,event,git,{**status,"API_URL":"https://example.invalid"}))
    reject(lambda:observe(env,event,git,{**status,"PUBLISHABLE_KEY":"sb_secret_synthetic"}))
    other="sb_publishable_"+"different"*5
    b=observe({**env,"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":other},event,git,{**status,"PUBLISHABLE_KEY":other})
    reject(lambda:compare(a,b,env,event,git))
    print("Local-only fingerprint contract self-tests passed.")

def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    try:
        with open(os.environ["GITHUB_EVENT_PATH"],encoding="utf-8") as f:event=json.load(f)
        if sys.argv[1:]==["--observe"]:
            linked=any(Path(p).exists() or Path(p).is_symlink() for p in ("supabase/.temp/project-ref","supabase/.temp/pooler-url"))
            # No remote status invocation; verify exact caller/Git identity and credentials/link first.
            exact_context(os.environ,event,real_git,linked)
            need(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")))
            status=json.loads(subprocess.check_output(["supabase","status","-o","json"],stderr=subprocess.DEVNULL,timeout=15))
            result=observe(os.environ,event,real_git,status,linked)
            with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as out:
                out.write("contract="+canonical(result).decode("ascii")+"\n")
            print("Local-only fingerprint observed (values omitted).")
        elif sys.argv[1:]==["--compare"]:
            compare(json.loads(os.environ["CONFIG_A"]),json.loads(os.environ["CONFIG_B"]),os.environ,event,real_git)
            print("Independent local configuration matches exactly.")
        else:raise ValueError()
    except Exception:
        raise SystemExit("Local configuration proof failed closed; values omitted.") from None

if __name__=="__main__":main()
