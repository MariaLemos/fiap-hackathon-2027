#!/usr/bin/env python3
"""Private recipient-side decrypt/verify of the sanctioned CMS artifact. Never uploads."""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tarfile, tempfile
from pathlib import Path

FORMAT = "CMS AuthEnvelopedData AES-256-GCM RSA-3072 OAEP-SHA256/MGF1-SHA256"
URL = "https://zoaxysnhxpksiwcyrpco.supabase.co"
def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def digest(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def verify_members(tar, name):
    members = tar.getmembers()
    require(len(members) == 2 and {m.name for m in members} == {name, "evidence.json"}, "Unexpected private bundle files")
    require(all(m.isfile() and not m.issparse() for m in members), "Not regular files")
    require(0 < tar.getmember(name).size < 512*1024*1024, "APK size outside limit")
    require(0 < tar.getmember("evidence.json").size < 65536, "Evidence size outside limit")

def evidence_valid(e, sha, abi, apk):
    require(e.get("sha") == sha and e.get("abis") == [abi] and e.get("backend") == URL, "Build identity mismatch")
    require(e.get("package") == "com.hackathon2027.app" and e.get("physicalDeviceValidated") is False, "Invalid build evidence")
    require(e.get("apkSha256") == digest(apk) and e.get("apkBytes") == apk.stat().st_size, "APK digest/size mismatch")
    require(isinstance(e.get("certificateSha256"), str) and re.fullmatch("[a-f0-9]{64}", e["certificateSha256"]), "Signature evidence malformed")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--cms",required=True,type=Path)
    p.add_argument("--receipt",required=True,type=Path)
    p.add_argument("--cert",required=True,type=Path)
    p.add_argument("--key",required=True,type=Path)
    p.add_argument("--sha",required=True)
    p.add_argument("--abi",required=True,choices=("arm64-v8a","armeabi-v7a","x86_64","x86"))
    p.add_argument("--foundation-run-id",required=True)
    p.add_argument("--out",required=True,type=Path)
    a=p.parse_args()
    require(re.fullmatch("[a-f0-9]{40}",a.sha) and re.fullmatch("[1-9][0-9]*",a.foundation_run_id), "Invalid expected build identity")
    require(not a.out.exists() and a.out.parent.is_dir(), "Use a new private output directory")
    require(a.receipt.stat().st_size < 65536, "Oversized receipt")
    r=json.loads(a.receipt.read_text(encoding="utf-8"))
    require(r.get("format")==FORMAT and r.get("sha")==a.sha and r.get("abi")==a.abi and r.get("foundationRunId")==a.foundation_run_id, "Receipt identity mismatch")
    require(r.get("ciphertextBytes")==a.cms.stat().st_size and r.get("ciphertextSha256")==digest(a.cms), "Ciphertext digest or size mismatch")
    require(a.cms.stat().st_size < 520*1024*1024, "Ciphertext too large")
    cert_der=subprocess.check_output(["openssl","x509","-in",str(a.cert),"-outform","DER"],stderr=subprocess.DEVNULL)
    require(r.get("recipientCertSha256")==hashlib.sha256(cert_der).hexdigest(), "Wrong recipient certificate")
    os.umask(0o077)
    # Never release output from a partial/tampered decrypt: GCM may write tentative
    # plaintext before final tag verification. Only process after successful exit.
    with tempfile.TemporaryDirectory(prefix=".crescedia-decrypt-",dir=a.out.parent) as td:
        private=Path(td)
        plain=private/"payload.tar"
        subprocess.run(["openssl","cms","-decrypt","-binary","-inform","DER","-recip",str(a.cert),"-inkey",str(a.key),"-in",str(a.cms),"-out",str(plain)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        name=f"CresceDia-demo-{a.sha[:12]}.apk"
        apk=private/name
        evidence=private/"evidence.json"
        with tarfile.open(plain,"r:") as t:
            verify_members(t,name)
            for n,dest in ((name,apk),("evidence.json",evidence)):
                with t.extractfile(n) as src, dest.open("xb") as dst:
                    shutil.copyfileobj(src,dst)
        e=json.loads(evidence.read_text(encoding="utf-8"))
        evidence_valid(e,a.sha,a.abi,apk)
        a.out.mkdir(mode=0o700)
        shutil.move(apk,a.out/name)
        shutil.move(evidence,a.out/"evidence.json")
    print("Ciphertext integrity, recipient, authenticated decrypt, safe tar, SHA/ABI and APK digest verified. Physical execution still pending.")
if __name__=="__main__":
    try:
        main()
    except (ValueError, TypeError, KeyError, OSError, tarfile.TarError, subprocess.CalledProcessError):
        print("Private decryption or verification failed; do not transfer output.",file=sys.stderr)
        sys.exit(1)
