#!/usr/bin/env python3
"""Real local Auth + PostgREST tests, never log keys, JWT, email, passwords or pairing codes."""
import base64
import concurrent.futures
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time
import uuid
from html import unescape
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler, urlopen
from urllib.error import HTTPError

API="http://127.0.0.1:54321"
MAIL="http://127.0.0.1:54324"
KEY=None

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*_args,**_kwargs):
        return None

def require(condition,label):
    if not condition:
        raise RuntimeError(label)

def request(url, body=None, token=None, method=None, redirect=True):
    headers={"Content-Type":"application/json"}
    if url.startswith(API+"/"):
        headers["apikey"]=KEY
        if token:
            headers["Authorization"]="Bearer "+token
    req=Request(url,data=json.dumps(body).encode() if body is not None else None,headers=headers,method=method)
    try:
        res=urlopen(req,timeout=20) if redirect else build_opener(NoRedirect).open(req,timeout=20)
    except HTTPError as error:
        res=error
    with res:
        raw=res.read()
        try:
            return res.code,json.loads(raw)
        except (ValueError,UnicodeError):
            return res.code,None

def rpc(token,name,args=None):
    status,payload=request(API+"/rest/v1/rpc/"+name,args or {},token)
    require(status==200 and isinstance(payload,dict) and isinstance(payload.get("ok"),bool),"RPC envelope: "+name+" HTTP "+str(status))
    return payload

def ok(token,name,args=None):
    result=rpc(token,name,args)
    require(result.get("ok"),"Expected success: "+name)
    return result["data"]

def expect_error(token,name,args,expected):
    result=rpc(token,name,args)
    require(result=={"ok":False,"error":expected},"Expected stable denial: "+name+"/"+expected)

def read(token,table,query="select=id"):
    status,payload=request(API+"/rest/v1/"+table+"?"+query,token=token)
    require(status==200 and isinstance(payload,list),"Scoped read: "+table)
    return payload

def confirm_mail(email):
    for _ in range(30):
        code,mail=request(MAIL+"/api/v1/messages")
        require(code==200 and isinstance(mail,dict),"Mailpit list failed")
        found=next((m for m in mail.get("messages",[]) if any(t.get("Address","").lower()==email.lower() for t in m.get("To",[]))),None)
        if found:
            break
        time.sleep(0.5)
    else:
        raise RuntimeError("Fixture confirmation mail missing")
    code,message=request(MAIL+"/api/v1/message/"+found["ID"])
    require(code==200 and isinstance(message,dict),"Mailpit message failed")
    raw=unescape(message.get("HTML","")+" "+message.get("Text",""))
    link=next((v for v in re.findall(r'https?://[^\s"<>]+',raw) if urlsplit(v).path=="/auth/v1/verify"),"")
    parsed=urlsplit(link)
    require(parsed.scheme=="http" and parsed.netloc in ("127.0.0.1:54321","localhost:54321"),"Unsafe confirmation origin")
    code,_=request(link,redirect=False)
    require(code in (302,303),"Confirmation failed")

def guardian():
    email="b04-"+secrets.token_hex(8)+"@example.com"
    password=secrets.token_urlsafe(24)+"aA1!"
    code,signup=request(API+"/auth/v1/signup",{"email":email,"password":password})
    require(code==200 and isinstance(signup,dict) and not signup.get("access_token"),"Guardian signup must require confirmation")
    code,_=request(API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
    require(code==400,"Unconfirmed adult must not login")
    confirm_mail(email)
    code,login=request(API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
    require(code==200 and isinstance(login,dict) and login.get("access_token"),"Confirmed adult login failed")
    return login["access_token"]

def anonymous():
    code,body=request(API+"/auth/v1/signup",{"data":{}})
    require(code==200 and isinstance(body,dict) and body.get("access_token") and body.get("user",{}).get("is_anonymous"),"Actual anonymous Auth failed")
    return body["access_token"]

def create_family(t,label):
    require(ok(t,"access_context")["kind"]=="unbound-guardian","New guardian must be unbound")
    require(read(t,"families")==[] and read(t,"profiles")==[] and read(t,"family_memberships")==[],"Unbound adult leaked data")
    ctx=ok(t,"create_family",{"p_name":"Família fictícia "+label,"p_guardian_name":"Responsável fictício "+label,"p_timezone":"America/Sao_Paulo"})
    require(ctx["kind"]=="guardian" and len(ctx["families"])==1,"Family bootstrap invalid")
    return ctx["families"][0]["id"],ctx["profile"]["id"]

def create_child(t,f,label):
    return ok(t,"create_child",{"p_family_id":f,"p_display_name":"Criança fictícia "+label})["id"]


def replacement_race(guardian_token,child_id,old_code):
    """Force family then code lock -> issuer waiting -> actual consume; never log fixture secrets."""
    consumer=anonymous()
    claims_part=consumer.split(".")[1]
    claims=json.loads(base64.urlsafe_b64decode(claims_part+"="*(-len(claims_part)%4)))
    uid=str(uuid.UUID(claims["sub"]))
    code_id=str(uuid.UUID(old_code["id"]))
    safe_child=str(uuid.UUID(child_id))
    require(re.fullmatch(r"[0-9]{8}",old_code["code"]) is not None,"Race fixture code invalid")
    # Local privileged harness orchestrates locks only. RPC runs as authenticated
    # using the real anonymous Auth identity, then PostgREST verifies actual RLS.
    command=["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1"]
    holder=subprocess.Popen(command,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,bufsize=1)
    def send(sql):
        holder.stdin.write(sql+"\n")
        holder.stdin.flush()
    def receive():
        line=holder.stdout.readline().strip()
        require(bool(line),"Race fixture SQL session exited")
        return line
    executor=concurrent.futures.ThreadPoolExecutor(max_workers=1)
    try:
        send("begin; set local statement_timeout='15s'; select pg_backend_pid(); select id from public.families where id=(select child_family_id from public.profiles where id='"+safe_child+"'::uuid) for no key update; select id from private.child_pairing_codes where id='"+code_id+"'::uuid for update;")
        holder_pid=int(receive())
        require(bool(uuid.UUID(receive())),"Race fixture failed to hold family")
        require(receive()==code_id,"Race fixture failed to hold code")
        pending=executor.submit(rpc,guardian_token,"generate_pairing_code",{"p_child_id":child_id})
        # Poll the actual database lock wait, not a guessed sleep. At this
        # point the issuer waits on the same family row, before acquiring code.
        deadline=time.monotonic()+8
        while time.monotonic()<deadline:
            require(not pending.done(),"Replacement passed the held code lock")
            waiting=subprocess.check_output(command+["-c","select exists(select 1 from pg_stat_activity where "+str(holder_pid)+"=any(pg_blocking_pids(pid)));"],text=True,stderr=subprocess.DEVNULL,timeout=5).strip()
            if waiting=="t":
                break
            time.sleep(0.1)
        else:
            raise RuntimeError("Replacement did not reach the expected lock wait")
        send("set local role authenticated; select set_config('request.jwt.claim.sub','"+uid+"',true); select public.pair_child_device('"+old_code["code"]+"','Race fixture device');")
        require(receive()==uid,"Race fixture identity was not set")
        consumed=json.loads(receive())
        require(consumed.get("ok") and consumed["data"]["kind"]=="child" and consumed["data"]["profile"]["id"]==child_id,"Concurrent consumer returned wrong typed result")
        send("commit; select 'committed';")
        require(receive()=="committed","Race fixture commit failed")
        replacement=pending.result(timeout=20)
        require(replacement.get("ok") and replacement["data"]["id"]!=code_id,"Concurrent replacement did not return a new typed code")
        require(ok(consumer,"access_context")["profile"]["id"]==child_id and read(consumer,"profiles")==[{"id":child_id}],"Concurrent consumer escaped RLS")
        require(read(consumer,"families")==[] and read(consumer,"family_memberships")==[],"Race child received family data")
        fresh=anonymous()
        expect_error(fresh,"pair_child_device",{"p_code":old_code["code"]},"invalid_code")
        require(ok(fresh,"pair_child_device",{"p_code":replacement["data"]["code"]})["profile"]["id"]==child_id,"Replacement code unusable")
        unused=anonymous()
        expect_error(unused,"pair_child_device",{"p_code":replacement["data"]["code"]},"invalid_code")
        require(ok(unused,"access_context")=={"kind":"unpaired-child"} and read(unused,"profiles")==[],"Replacement replay created an unexpected binding")
        require(len(ok(guardian_token,"list_child_devices",{"p_child_id":child_id}))==2,"Race created incorrect number of device links")
        print("Deterministic replacement vs consumption lock race, typed results, one link per code, RLS and replay denial: PASS")
    finally:
        holder.stdin.close()
        holder.terminate()
        try:
            holder.wait(timeout=5)
        except subprocess.TimeoutExpired:
            holder.kill()
            holder.wait(timeout=5)
        executor.shutdown(wait=True)

def main():
    global KEY
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and
      not Path("supabase/.temp/project-ref").exists() and not Path("supabase/.temp/pooler-url").exists(),"Remote credentials/link forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True))
    require((status.get("API_URL") or status.get("api_url")) in (API,"http://localhost:54321"),"Unexpected API target")
    KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    require(isinstance(KEY,str) and KEY and not KEY.startswith("sb_secret_"),"Local public key unavailable")

    # The first fixture already exercises the entire B02 local Auth/Mailpit
    # smoke: signup, pre-confirmation denial, local link, confirmation and login.
    a=guardian()
    print("B02 local Auth signup, pre-confirmation denial, Mailpit capture, confirmation and login: PASS")
    b=guardian()
    fa,ga=create_family(a,"A")
    fb,gb=create_family(b,"B")
    a1,a2,b1=create_child(a,fa,"A1"),create_child(a,fa,"A2"),create_child(b,fb,"B1")
    require({x["id"] for x in ok(a,"access_context")["families"][0]["children"]}=={a1,a2},"Multiple children missing")
    require({x["id"] for x in read(a,"profiles")}=={ga,a1,a2},"Adult A RLS wrong scope")
    require({x["id"] for x in read(b,"profiles")}=={gb,b1},"Adult B RLS wrong scope")
    require(read(a,"families")==[{"id":fa}] and read(b,"families")==[{"id":fb}],"Family isolation failed")
    expect_error(a,"create_child",{"p_family_id":fb,"p_display_name":"Fixture denied"},"forbidden")
    expect_error(a,"generate_pairing_code",{"p_child_id":b1},"forbidden")
    expect_error(a,"list_child_devices",{"p_child_id":b1},"forbidden")
    expect_error(a,"create_family",{"p_name":"Duplicate","p_guardian_name":"Fixture","p_timezone":"UTC"},"conflict")
    # Direct PostgREST write does not permit changing roles or bypassing the RPC.
    code,_=request(API+"/rest/v1/profiles",{"kind":"guardian","display_name":"Fixture forged"},a)
    require(code>=400,"Direct arbitrary profile insert allowed")
    print("Confirmed adult bootstrap, 2 isolated families, multiple children, forged IDs/direct write denial: PASS")

    c,d=anonymous(),anonymous()
    require(ok(c,"access_context")=={"kind":"unpaired-child"},"Unpaired anonymous identity not isolated")
    require(read(c,"profiles")==[] and read(c,"families")==[] and read(c,"family_memberships")==[],"Unpaired data leak")
    expect_error(c,"create_family",{"p_name":"Fixture","p_guardian_name":"Fixture","p_timezone":"UTC"},"unauthorized")
    expect_error(c,"create_child",{"p_family_id":fa,"p_display_name":"Fixture"},"forbidden")
    code=ok(a,"generate_pairing_code",{"p_child_id":a1})
    require(re.fullmatch(r"[0-9]{8}",code["code"]) is not None,"Code format incorrect")
    expect_error(a,"pair_child_device",{"p_code":code["code"]},"unauthorized")
    # Two separate real HTTP requests, synchronized start. One code can bind only one identity.
    barrier=threading.Barrier(2)
    def attempt(t):
        barrier.wait(timeout=5)
        return t,rpc(t,"pair_child_device",{"p_code":code["code"],"p_device_label":"Fixture device"})
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        results=list(executor.map(attempt,(c,d)))
    winners=[t for t,r in results if r.get("ok")]
    losers=[t for t,r in results if r=={"ok":False,"error":"invalid_code"}]
    require(len(winners)==1 and len(losers)==1,"Concurrent pairing did not choose exactly one winner")
    winner,loser=winners[0],losers[0]
    require(ok(loser,"access_context")=={"kind":"unpaired-child"} and read(loser,"profiles")==[],"Losing binding orphan")
    expect_error(loser,"pair_child_device",{"p_code":code["code"]},"invalid_code")
    require(ok(winner,"access_context")["profile"]["id"]==a1 and read(winner,"profiles")==[{"id":a1}],"Child profile/sibling isolation failure")
    require(read(winner,"families")==[] and read(winner,"family_memberships")==[],"Child received general family tables")
    expect_error(winner,"create_child",{"p_family_id":fa,"p_display_name":"Fixture denied"},"forbidden")
    expect_error(winner,"generate_pairing_code",{"p_child_id":a2},"forbidden")
    require(len(ok(a,"list_child_devices",{"p_child_id":a1}))==1,"Pair created incorrect number of devices")
    print("Real anonymous Auth, no pre-link data, concurrent consume exactly once, sibling isolation: PASS")

    devices=ok(a,"list_child_devices",{"p_child_id":a1})
    access=devices[0]["id"]
    expect_error(b,"revoke_profile_access",{"p_access_id":access},"forbidden")
    expect_error(winner,"revoke_profile_access",{"p_access_id":access},"forbidden")
    ok(a,"revoke_profile_access",{"p_access_id":access})
    require(ok(winner,"access_context")=={"kind":"revoked"} and read(winner,"profiles")==[],"JWT still grants data after revocation")
    expect_error(winner,"pair_child_device",{"p_code":"12345678"},"invalid_state")
    fresh=anonymous()
    second=ok(a,"generate_pairing_code",{"p_child_id":a1})
    require(ok(fresh,"pair_child_device",{"p_code":second["code"]})["profile"]["id"]==a1,"Re-pair did not preserve child")
    require(len(ok(a,"list_child_devices",{"p_child_id":a1}))==2,"Re-pair did not preserve access history")
    third=ok(a,"generate_pairing_code",{"p_child_id":a2})
    ok(a,"revoke_pairing_code",{"p_code_id":third["id"]})
    expect_error(loser,"pair_child_device",{"p_code":third["code"]},"invalid_code")
    print("Cross-family revocation denied, old JWT revoked, new device same profile, revoked code denied: PASS")

    race_code=ok(a,"generate_pairing_code",{"p_child_id":a2})
    replacement_race(a,a2,race_code)

    limited=anonymous()
    for _ in range(5):
        expect_error(limited,"pair_child_device",{"p_code":"malformed"},"invalid_code")
    expect_error(limited,"pair_child_device",{"p_code":"malformed"},"rate_limited")
    require(ok(limited,"access_context")=={"kind":"unpaired-child"} and read(limited,"profiles")==[],"Rate-limited identity bound")
    print("Failed attempts commit; sixth attempt rate-limited without binding: PASS")

if __name__=="__main__":
    main()
