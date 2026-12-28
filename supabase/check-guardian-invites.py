#!/usr/bin/env python3
"""Real local Edge/Mailpit/Auth/PostgREST B05 proof. No token, email, password logs."""
import base64
import concurrent.futures
import importlib.util
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading
import time
import uuid

spec=importlib.util.spec_from_file_location("family_access_fixture",Path(__file__).with_name("check-family-access.py"))
f=importlib.util.module_from_spec(spec)
spec.loader.exec_module(f)

def recipient():
    email="b05-"+secrets.token_hex(8)+"@example.com"
    password=secrets.token_urlsafe(24)+"aA1!"
    code,body=f.request(f.API+"/auth/v1/signup",{"email":email,"password":password})
    f.require(code==200 and not body.get("access_token"),"B05 signup failed")
    f.confirm_mail(email)
    code,body=f.request(f.API+"/auth/v1/token?grant_type=password",{"email":email,"password":password})
    f.require(code==200 and body.get("access_token"),"B05 verified login failed")
    return email,body["access_token"]

def issue(token,family,email=None,invitation_id=None):
    args={"action":"resend","familyId":family,"invitationId":invitation_id} if invitation_id else {"action":"issue","familyId":family,"email":email}
    status,reply=f.request(f.API+"/functions/v1/guardian-invite",args,token)
    f.require(status==200 and isinstance(reply,dict) and isinstance(reply.get("ok"),bool),"Edge typed envelope failed")
    f.require("token" not in reply and "attemptId" not in reply,"Edge returned credential")
    return reply

def capture(email,previous=None):
    for _ in range(30):
        status,mail=f.request(f.MAIL+"/api/v1/messages")
        f.require(status==200,"Mailpit unavailable")
        for m in mail.get("messages",[]):
            if m["ID"]==previous or m.get("Subject")!="Convite para CresceDia" or not any(t.get("Address","").lower()==email.lower() for t in m.get("To",[])):
                continue
            status,message=f.request(f.MAIL+"/api/v1/message/"+m["ID"])
            f.require(status==200,"Invitation mail unavailable")
            token=re.search(r"\b[0-9a-f]{64}\b",message.get("Text",""))
            f.require(token is not None,"Invitation code not found")
            return token.group(0),m["ID"]
        time.sleep(0.5)
    raise RuntimeError("Synthetic invitation mail not captured")

def accept(token,invitation_code):
    return f.rpc(token,"accept_guardian_invitation",{"p_token":invitation_code,"p_display_name":"Responsável convidado"})

def expire(invite_id):
    safe_id=str(uuid.UUID(invite_id))
    # Fixture only: force expiry rather than sleeping 48h. No plaintext secret.
    subprocess.run(["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-c",
        "update private.family_invitations set created_at=clock_timestamp()-interval '2 days', expires_at=clock_timestamp()-interval '1 day' where id='"+safe_id+"'::uuid;"],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)

def main():
    f.require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")) and not Path("supabase/.temp/project-ref").exists(),"Remote fixture forbidden")
    status=json.loads(subprocess.check_output(["supabase","status","-o","json"],text=True,stderr=subprocess.DEVNULL))
    f.require((status.get("API_URL") or status.get("api_url")) in (f.API,"http://localhost:54321"),"Unexpected API target")
    f.KEY=status.get("PUBLISHABLE_KEY") or status.get("ANON_KEY")
    f.require(isinstance(f.KEY,str) and not f.KEY.startswith("sb_secret_"),"Missing public local key")
    a,b=f.guardian(),f.guardian()
    fa,ga=f.create_family(a,"Convite A")
    fb,gb=f.create_family(b,"Convite B")
    child=f.create_child(a,fa,"Convite")
    email,c=recipient()
    anon=f.anonymous()
    f.require(issue(b,fa,email)=={"ok":False,"error":"forbidden"},"Cross-family issue permitted")
    f.require(issue(anon,fa,email)=={"ok":False,"error":"unauthorized"},"Child/anonymous issued invite")
    status,_=f.request(f.API+"/rest/v1/rpc/issue_guardian_invitation",{"p_actor_auth_id":ga,"p_family_id":fa,"p_email":email},a)
    f.require(status>=400,"Authenticated caller accessed server token RPC")
    # Actual chunked request, no Content-Length: body cap must work while streaming.
    conn=http.client.HTTPConnection('127.0.0.1',54321,timeout=20)
    try:
        chunks=[b'{"action":"issue","email":"',b'a'*2048,b'b'*2048,b'c'*128,b'"}']
        conn.request('POST','/functions/v1/guardian-invite',body=iter(chunks),headers={'apikey':f.KEY,'Authorization':'Bearer '+a,'Content-Type':'application/json'},encode_chunked=True)
        response=conn.getresponse()
        payload=json.loads(response.read())
        f.require(response.status==200 and payload=={"ok":False,"error":"validation_error"},"Oversized chunked body was not rejected")
    finally:
        conn.close()
    f.require(f.ok(a,"list_guardian_invites",{"p_family_id":fa})["invitations"]==[],"Oversized request wrote invitation")
    first=issue(a,fa,email)
    if not (first.get("ok") and first["data"]["delivery"]=="sent"):
        # Controlled local diagnostic: print only service names and pre-defined
        # delivery stage/HTTP codes from Edge logs; never raw request/error logs.
        names=subprocess.check_output(["docker","ps","--format","{{.Names}}"],text=True,timeout=10)
        for name in names.splitlines():
            if re.fullmatch(r"supabase_(?:mailpit|inbucket|edge_runtime|edge-runtime)_crescedia-local",name):
                print("B05 local service:",name)
                if "edge" in name:
                    logs=subprocess.run(["docker","logs",name],text=True,capture_output=True,timeout=10)
                    for stage in re.findall(r"B05_MAILPIT (?:http_status=[0-9]{3}|recipient_rejected|transport_error|transport_not_configured|probe_(?:mailpit|inbucket)(?:=[0-9]{3}|_error))",logs.stdout+"\n"+logs.stderr):
                        print(stage)
        raise RuntimeError("Local Mailpit Edge delivery failed")
    token,msg=capture(email)
    f.require(accept(b,token)=={"ok":False,"error":"invalid_code"},"Wrong verified recipient accepted")
    f.require(accept(anon,token)=={"ok":False,"error":"unauthorized"},"Anonymous accepted invitation")
    f.require(f.read(c,"families")==[] and f.read(c,"profiles")==[],"Unbound recipient reads family before acceptance")
    resent=issue(a,fa,invitation_id=first["data"]["id"])
    f.require(resent.get("ok") and resent["data"]["id"]==first["data"]["id"] and resent["data"]["delivery"]=="sent","Resend did not preserve one intention")
    replacement,_=capture(email,msg)
    f.require(replacement!=token and accept(c,token)=={"ok":False,"error":"invalid_code"},"Old token survived rotation")
    barrier=threading.Barrier(2)
    def race(_):
        barrier.wait(timeout=5)
        return accept(c,replacement)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        results=list(executor.map(race,range(2)))
    f.require(sum(x.get("ok") is True for x in results)==1 and sum(x=={"ok":False,"error":"invalid_code"} for x in results)==1,"Invitation concurrent replay not atomic")
    f.require(f.read(c,"families")==[{"id":fa}] and f.read(b,"families")==[{"id":fb}],"Second guardian RLS incorrect")
    f.require(any(x["id"]==child for x in f.read(c,"profiles")),"Invited guardian cannot see authorized child")
    second_child=f.create_child(c,fa,"Equivalent")
    f.require(any(x["id"]==second_child for x in f.read(a,"profiles")),"Equivalent authorization not shared")
    f.expect_error(c,"create_child",{"p_family_id":fb,"p_display_name":"Forbidden"},"forbidden")
    members=f.ok(a,"list_guardian_invites",{"p_family_id":fa})["members"]
    f.require(len(members)==2,"Duplicate membership or missing guardian")
    own=next(m for m in members if m["isSelf"])
    other=next(m for m in members if not m["isSelf"])
    f.expect_error(b,"revoke_guardian_membership",{"p_family_id":fa,"p_membership_id":other["id"]},"forbidden")
    f.expect_error(anon,"list_guardian_invites",{"p_family_id":fa},"forbidden")
    # Use a second existing identity to check expiry/revoke and prevent replay without extra Auth email rate.
    exp_email,exp_user=recipient()
    expired=issue(a,fa,exp_email)
    f.require(expired.get("ok"),"Expiry fixture issue failed")
    expired_token,expired_message= capture(exp_email)
    expire(expired["data"]["id"])
    f.require(accept(exp_user,expired_token)=={"ok":False,"error":"invalid_code"},"Expired token accepted")
    f.require(any(i["id"]==expired["data"]["id"] and i["status"]=="expired" for i in f.ok(a,"list_guardian_invites",{"p_family_id":fa})["invitations"]),"Expiry status wrong")
    rev_email,rev_user=recipient()
    revoked=issue(a,fa,rev_email)
    f.require(revoked.get("ok"),"Revocation fixture issue failed")
    revoked_token,revoked_message= capture(rev_email)
    f.ok(c,"revoke_guardian_invitation",{"p_family_id":fa,"p_invitation_id":revoked["data"]["id"]})
    f.require(accept(rev_user,revoked_token)=={"ok":False,"error":"invalid_code"},"Revoked token accepted")
    f.require(any(i["id"]==revoked["data"]["id"] and i["status"]=="revoked" for i in f.ok(a,"list_guardian_invites",{"p_family_id":fa})["invitations"]),"Invited guardian cannot revoke invite")
    # Two reciprocal removals contend for the same family lock; one must remain.
    barrier=threading.Barrier(2)
    def remove(pair):
        actor,membership=pair
        barrier.wait(timeout=5)
        return actor,f.rpc(actor,"revoke_guardian_membership",{"p_family_id":fa,"p_membership_id":membership})
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        removals=list(executor.map(remove,[(a,other["id"]),(c,own["id"])]))
    winners=[t for t,r in removals if r.get("ok")]
    losers=[t for t,r in removals if not r.get("ok")]
    f.require(len(winners)==1 and len(losers)==1,"Concurrent removal did not preserve last guardian")
    survivor,removed=winners[0],losers[0]
    f.require(f.ok(removed,"access_context")=={"kind":"revoked"} and f.read(removed,"families")==[] and f.read(removed,"profiles")==[],"Removed old JWT still authorized")
    remaining=f.ok(survivor,"list_guardian_invites",{"p_family_id":fa})["members"]
    f.require(len(remaining)==1,"Last guardian count wrong")
    f.expect_error(survivor,"revoke_guardian_membership",{"p_family_id":fa,"p_membership_id":remaining[0]["id"]},"invalid_state")
    part=removed.split(".")[1]
    removed_email=json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["email"]
    reactivation=issue(survivor,fa,removed_email)
    f.require(reactivation.get("ok"),"Reactivation invitation failed")
    # Prior invite mail may exist for c; pick the newly delivered message by the latest ID.
    react_token,_=capture(removed_email)
    f.require(accept(removed,react_token).get("ok"),"Revoked guardian cannot reactivate by valid invitation")
    f.require(len(f.ok(survivor,"list_guardian_invites",{"p_family_id":fa})["members"])==2,"Reactivation did not preserve membership")
    audit=subprocess.check_output(["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-c", "select count(distinct actor_profile_id)>=2 and count(*) filter(where action='accepted')=2 and count(*) filter(where action='membership_revoked')=1 from private.family_invitation_audit where family_id='"+str(uuid.UUID(fa))+"'::uuid;"],text=True,stderr=subprocess.DEVNULL,timeout=10).strip()
    f.require(audit=="t","Actor audit incomplete")
    # Orphaned Auth identity: clean its stale membership even when only
    # one effective guardian remains. Deleting only this synthetic Auth fixture.
    part=removed.split(".")[1]
    orphan_auth=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    subprocess.run(["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-c",
        "delete from auth.users where id='"+orphan_auth+"'::uuid;"],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
    members=f.ok(survivor,"list_guardian_invites",{"p_family_id":fa})["members"]
    orphan=next(m for m in members if not m["isSelf"])
    survivor_member=next(m for m in members if m["isSelf"])
    f.expect_error(survivor,"revoke_guardian_membership",{"p_family_id":fa,"p_membership_id":survivor_member["id"]},"invalid_state")
    f.ok(survivor,"revoke_guardian_membership",{"p_family_id":fa,"p_membership_id":orphan["id"]})
    f.require(len(f.ok(survivor,"list_guardian_invites",{"p_family_id":fa})["members"])==1,"Orphan cleanup lost live guardian")
    # An active membership may survive Auth deletion or profile archival.
    # Preserve an independently active guardian in the second family so the
    # invitation denial cannot be attributed to an empty/archived family.
    part=survivor.split(".")[1]
    survivor_email=json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["email"]
    invite_survivor=issue(b,fb,survivor_email)
    f.require(invite_survivor.get("ok"),"Second family guardian invite failed")
    survivor_token,_=capture(survivor_email)
    f.require(accept(survivor,survivor_token).get("ok"),"Second family guardian acceptance failed")
    archived_invite=issue(b,fb,exp_email)
    f.require(archived_invite.get("ok"),"Archive issuer fixture invite failed")
    archived_token,_=capture(exp_email,expired_message)
    # Fixtures only: simulate externally archived profile while keeping membership row.
    safe_profile=str(uuid.UUID(gb))
    command=["docker","exec","-i","supabase_db_crescedia-local","psql","-X","-qAt","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-c"]
    def local_sql(statement):
        subprocess.run(command+[statement],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
    local_sql("update public.profiles set archived_at=clock_timestamp() where id='"+safe_profile+"'::uuid;")
    f.require(accept(exp_user,archived_token)=={"ok":False,"error":"invalid_code"},"Archived issuer authorized a new membership")
    f.require(f.read(exp_user,"families")==[],"Archived issuer granted family data")
    f.require(any(m["isSelf"] for m in f.ok(survivor,"list_guardian_invites",{"p_family_id":fb})["members"]),"Live second guardian unavailable")
    local_sql("update public.profiles set archived_at=null where id='"+safe_profile+"'::uuid;")
    deleted_invite=issue(b,fb,rev_email)
    f.require(deleted_invite.get("ok"),"Deleted issuer fixture invite failed")
    deleted_token,_=capture(rev_email,revoked_message)
    part=b.split(".")[1]
    issuer_auth=str(uuid.UUID(json.loads(base64.urlsafe_b64decode(part+"="*(-len(part)%4)))["sub"]))
    local_sql("delete from auth.users where id='"+issuer_auth+"'::uuid;")
    f.require(accept(rev_user,deleted_token)=={"ok":False,"error":"invalid_code"},"Deleted issuer authorized a new membership")
    f.require(f.read(rev_user,"families")==[] and f.read(rev_user,"profiles")==[],"Deleted issuer granted protected data")
    f.require(any(m["isSelf"] for m in f.ok(survivor,"list_guardian_invites",{"p_family_id":fb})["members"]),"Live guardian lost access")
    print("B05 archived/deleted issuer denied despite surviving membership and remaining valid guardian: PASS")
    print("B05 bounded chunked body and orphan cleanup preserve last active guardian: PASS")
    print("B05 local Edge/Mailpit, recipient verification, rotation, concurrent acceptance, equivalent permissions, RLS, expiry/revocation, concurrent last guardian and old JWT denial: PASS")
if __name__=="__main__":
    main()
