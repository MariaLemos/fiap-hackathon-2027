#!/usr/bin/env python3
"""Proof-only contract for public local test APKs; no transfer or deployment."""
import base64
import hashlib
import io
import json
import re
import tarfile
import zipfile

URL="http://10.0.2.2:54321"
MAX=256*1024*1024
SHA=re.compile("[0-9a-f]{40}")
DIGEST=re.compile("[0-9a-f]{64}")
BUILD={"abi":"x86_64","task":"assembleRelease","localSmoke":"1","signing":"ci-debug"}

def need(ok):
    if not ok: raise ValueError("Unverified local APK proof")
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

def apk_config(apk,status,env):
    key,fp=local_config(status,env)
    need(isinstance(apk,bytes) and 0<len(apk)<=MAX)
    forbidden=[status.get(k) for k in ("SERVICE_ROLE_KEY","SECRET_KEY","JWT_SECRET","DB_URL","S3_PROTOCOL_ACCESS_KEY_SECRET")]
    forbidden=[v for v in forbidden if isinstance(v,str) and len(v)>=16 and v!=key]
    with zipfile.ZipFile(io.BytesIO(apk)) as z:
        infos=z.infolist()
        need(0<len(infos)<=10000 and len(set(z.namelist()))==len(infos))
        need(sum(i.file_size for i in infos)<=700*1024*1024)
        need(all(not i.filename.startswith("/") and ".." not in i.filename.split("/") and "\\" not in i.filename and not i.flag_bits&1 for i in infos))
        native={i.filename.split("/")[1] for i in infos if i.filename.startswith("lib/") and len(i.filename.split("/"))>=3 and i.filename.endswith(".so")}
        need(native=={"x86_64"} and "AndroidManifest.xml" in z.namelist() and "assets/index.android.bundle" in z.namelist())
        for i in infos:
            if not i.is_dir():
                body=z.read(i)
                need(not any(v.encode() in body or v.encode("utf-16le") in body for v in forbidden))
        bundle=z.read("assets/index.android.bundle")
        need(all(any(v.encode(enc) in bundle for enc in ("utf-8","utf-16le")) for v in (URL,key)))
    return fp

def identity(ctx):
    need(set(ctx)=={"head","merge","tree","run","attempt"})
    need(all(isinstance(ctx[k],str) and SHA.fullmatch(ctx[k]) for k in ("head","merge","tree")))
    need(all(type(ctx[k]) is int and ctx[k]>0 for k in ("run","attempt")))
def name(ctx):return f"local-test-apk-{ctx['run']}-{ctx['attempt']}-{ctx['head']}"
def manifest(apk,ctx,fp,certificate):
    identity(ctx)
    need(DIGEST.fullmatch(fp) and DIGEST.fullmatch(certificate) and 0<len(apk)<=MAX)
    return {"schema":1,"kind":"local-only-public-test-apk",**ctx,"build":BUILD,
            "configDigest":fp,"certificateDigest":certificate,"apkDigest":digest(apk),"apkBytes":len(apk)}

def pack(apk,m):
    need(m["apkDigest"]==digest(apk) and m["apkBytes"]==len(apk))
    out=io.BytesIO()
    with tarfile.open(fileobj=out,mode="w",format=tarfile.USTAR_FORMAT) as tar:
        for n,b in (("manifest.json",canonical(m)),("local-test.apk",apk)):
            member=tarfile.TarInfo(n);member.mode=0o644;member.size=len(b);member.mtime=0
            tar.addfile(member,io.BytesIO(b))
    return out.getvalue()

def verify(blob,meta,artifact_id,artifact_digest,ctx,status,env,certificate):
    identity(ctx)
    need(isinstance(blob,bytes) and 0<len(blob)<=MAX+65536)
    need(type(artifact_id) is int and artifact_id>0 and DIGEST.fullmatch(artifact_digest))
    need(meta.get("id")==artifact_id and meta.get("name")==name(ctx) and meta.get("expired") is False)
    need(meta.get("size_in_bytes")==len(blob) and meta.get("digest")=="sha256:"+artifact_digest== "sha256:"+digest(blob))
    need(meta.get("workflow_run",{}).get("id")==ctx["run"] and meta.get("workflow_run",{}).get("head_sha")==ctx["head"])
    with tarfile.open(fileobj=io.BytesIO(blob),mode="r:") as tar:
        members=tar.getmembers()
        need([m.name for m in members]==["manifest.json","local-test.apk"])
        need(all(m.isreg() and m.mode==0o644 and not m.pax_headers for m in members))
        need(0<members[0].size<=8192 and 0<members[1].size<=MAX)
        raw=tar.extractfile(members[0]).read();apk=tar.extractfile(members[1]).read()
    expected=manifest(apk,ctx,apk_config(apk,status,env),certificate)
    need(raw==canonical(expected) and blob==pack(apk,expected))
    return apk

def self_test():
    key="sb_publishable_"+"local"*8;secret="synthetic-forbidden-"+"x"*24
    status={"API_URL":"http://127.0.0.1:54321","PUBLISHABLE_KEY":key,"SERVICE_ROLE_KEY":secret}
    env={"EXPO_PUBLIC_SUPABASE_URL":URL,"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":key,"CRESCEDIA_LOCAL_BACKEND_SMOKE":"1"}
    ctx={"head":"a"*40,"merge":"b"*40,"tree":"c"*40,"run":42,"attempt":2};cert="d"*64
    def fake(payload=None,abi="x86_64"):
        stream=io.BytesIO()
        with zipfile.ZipFile(stream,"w") as z:
            z.writestr("AndroidManifest.xml",b"synthetic")
            z.writestr("lib/"+abi+"/libtest.so",b"synthetic")
            z.writestr("assets/index.android.bundle",payload if payload is not None else (URL+key).encode())
        return stream.getvalue()
    apk=fake();m=manifest(apk,ctx,apk_config(apk,status,env),cert);blob=pack(apk,m);d=digest(blob)
    meta={"id":55,"name":name(ctx),"expired":False,"size_in_bytes":len(blob),"digest":"sha256:"+d,
          "workflow_run":{"id":42,"head_sha":ctx["head"]}}
    assert verify(blob,meta,55,d,ctx,status,env,cert)==apk
    def reject(fn):
        try:fn()
        except (ValueError,TypeError,KeyError,zipfile.BadZipFile,tarfile.TarError):return
        raise AssertionError("Unsafe proof accepted")
    for changes in ({"id":56},{"name":"other"},{"expired":True},{"size_in_bytes":0},{"digest":"sha256:"+"f"*64},
                    {"workflow_run":{"id":43,"head_sha":ctx["head"]}},{"workflow_run":{"id":42,"head_sha":"f"*40}}):
        reject(lambda:verify(blob,{**meta,**changes},55,d,ctx,status,env,cert))
    for field,value in (("run",43),("attempt",3),("head","e"*40),("merge","e"*40),("tree","e"*40)):
        reject(lambda:verify(blob,meta,55,d,{**ctx,field:value},status,env,cert))
    reject(lambda:verify(blob+b"x",meta,55,d,ctx,status,env,cert))
    reject(lambda:verify(blob,meta,55,"f"*64,ctx,status,env,cert))
    reject(lambda:verify(blob,meta,55,d,ctx,status,env,"f"*64))
    for changes in ({"SUPABASE_ACCESS_TOKEN":"synthetic"},{"CRESCEDIA_LOCAL_BACKEND_SMOKE":"0"},
                    {"EXPO_PUBLIC_SUPABASE_URL":"https://example.invalid"},{"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":"sb_publishable_other"}):
        reject(lambda:local_config(status,{**env,**changes}))
    for bad in (fake(b"missing public config"),fake((key+URL+secret).encode()),fake(abi="arm64-v8a")):
        reject(lambda:apk_config(bad,status,env))
    for role in ("anon","service_role"):
        payload=base64.urlsafe_b64encode(canonical({"role":role})).decode().rstrip("=")
        token="e30."+payload+".c2lnbmF0dXJl"
        st={**status,"PUBLISHABLE_KEY":token};ee={**env,"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":token}
        if role=="anon":assert local_config(st,ee)[0]==token
        else:reject(lambda:local_config(st,ee))
    def bad_tar(member_name):
        out=io.BytesIO()
        with tarfile.open(fileobj=out,mode="w") as tar:
            member=tarfile.TarInfo(member_name);member.size=1;member.mode=0o644
            tar.addfile(member,io.BytesIO(b"x"))
        return out.getvalue()
    for wrong in (bad_tar("../local-test.apk"),bad_tar("other"),pack(apk,{**m,"tree":"e"*40})):
        wrong_digest=digest(wrong);wrong_meta={**meta,"digest":"sha256:"+wrong_digest,"size_in_bytes":len(wrong)}
        reject(lambda:verify(wrong,wrong_meta,55,wrong_digest,ctx,status,env,cert))
    other="sb_publishable_"+"other"*8
    reject(lambda:verify(blob,meta,55,d,ctx,{**status,"PUBLISHABLE_KEY":other},
                       {**env,"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":other},cert))
    print("Local APK contract self-tests passed (synthetic only).")
if __name__=="__main__":
    import sys
    if sys.argv[1:]!=["--self-test"]:raise SystemExit(2)
    self_test()
