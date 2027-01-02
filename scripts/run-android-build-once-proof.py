#!/usr/bin/env python3
"""Read-only provenance for the experimental build-once test APK."""
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET

apk = runpy.run_path("scripts/verify-local-apk-proof.py")
cfg = runpy.run_path("scripts/android-local-config-proof.py")
GROUPS = {
    "A": ("foundation", "b04-revoked", "b06-task-definition", "b05-issue", "b05-accept"),
    "B": ("b07-routine", "b08-guided", "b09-choices"),
    "C": ("b10-completion", "b11-rewards"),
}
def require(ok):
    if not ok:
        raise ValueError("Proof refused")
def context():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    linked = any(Path(p).exists() or Path(p).is_symlink() for p in ("supabase/.temp/project-ref","supabase/.temp/pooler-url"))
    raw = cfg["exact_context"](os.environ,event,cfg["real_git"],linked)
    return {**raw,"run":int(raw["run"]),"attempt":int(raw["attempt"])}
def local_status():
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN","SUPABASE_DB_URL")))
    return json.loads(subprocess.check_output(["supabase","status","-o","json"],stderr=subprocess.DEVNULL,timeout=15))
def parse_certificate(s):
    # SDK37 labels the effective APK signer by scheme. Match certificate DN
    # and digest on the exact same single signer; never match public key digest.
    digests=re.findall(r"^(.+?)certificate SHA-256 digest:[ \t]*([a-fA-F0-9]{64})[ \t]*$",s,re.M)
    names=re.findall(r"^(.+?)certificate DN:[ \t]*(.*)$",s,re.M)
    counts=re.findall(r"^Number of signers:[ \t]*(.*)$",s,re.M)
    require(not counts or counts==["1"])
    require(len(digests)==1 and len(names)==1)
    label,digest=digests[0]
    require(label in ("Signer #1 ","V2 Signer: ","V3.0 Signer: "))
    require(names[0]==(label,"CN=Android Debug, O=Android, C=US"))
    require(re.search(r"^Verified using v[23] scheme[^\n]*:[ \t]*true[ \t]*$",s,re.M) is not None)
    return digest.lower()
def certificate(path):
    exe=Path(os.environ["ANDROID_HOME"])/"build-tools"/"37.0.0"/"apksigner"
    require(exe.is_file())
    out=subprocess.check_output([str(exe),"verify","--verbose","--print-certs",str(path)],stderr=subprocess.DEVNULL,timeout=60,text=True)
    return parse_certificate(out)
def emit(values):
    with open(os.environ["GITHUB_OUTPUT"],"a",encoding="utf-8") as f:
        for key,val in values.items():
            require(re.fullmatch(r"[A-Za-z0-9_.-]+",str(val)) is not None)
            f.write(f"{key}={val}\n")
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None
def metadata(artifact_id):
    require(artifact_id>0)
    req=urllib.request.Request(f"https://api.github.com/repos/{cfg['REPO']}/actions/artifacts/{artifact_id}",headers={"Accept":"application/vnd.github+json","Authorization":"Bearer "+os.environ["GH_READ_TOKEN"],"X-GitHub-Api-Version":"2022-11-28"})
    with urllib.request.build_opener(NoRedirect()).open(req,timeout=20) as response:
        require(response.status==200)
        return json.loads(response.read(65537))
def check_report(raw, flow):
    require(0<len(raw)<=65536 and b"<!DOCTYPE" not in raw.upper() and b"<!ENTITY" not in raw.upper())
    root=ET.fromstring(raw)
    require(root.tag=="testsuites" and len(root)==1 and root[0].tag=="testsuite")
    suite=root[0]
    require(suite.get("name")==flow and suite.get("tests")=="1" and suite.get("failures")=="0")
    require(all(suite.get(key,"0")=="0" for key in ("errors","skipped")))
    require(len(suite)==1 and suite[0].tag=="testcase")
    case=suite[0]
    require(case.get("name")==flow+"-1" and case.get("classname")==flow and case.get("status")=="SUCCESS" and len(case)==0)
def reports(directory, group):
    require(group in GROUPS)
    expected={name+".report.xml" for name in GROUPS[group]}
    seen={p.name for p in directory.glob("*.report.xml")}
    require(seen==expected)
    for file in expected:
        path=directory/file
        require(path.is_file() and not path.is_symlink())
        check_report(path.read_bytes(),file.removesuffix(".report.xml"))
def self_test():
    legacy=("Verified using v2 scheme (APK Signature Scheme v2): true\n"
            "Signer #1 certificate DN: CN=Android Debug, O=Android, C=US\n"
            "Signer #1 certificate SHA-256 digest: "+"a"*64)
    sdk37=("Verified using v3 scheme (APK Signature Scheme v3): true\nNumber of signers: 1\n"
           "V3.0 Signer: certificate DN: CN=Android Debug, O=Android, C=US\n"
           "V3.0 Signer: certificate SHA-256 digest: "+"A"*64+"\n"
           "V3.0 Signer: public key SHA-256 digest: "+"b"*64)
    sdk37v2=sdk37.replace("v3 scheme (APK Signature Scheme v3)","v2 scheme (APK Signature Scheme v2)").replace("V3.0 Signer: ","V2 Signer: ")
    for val in (legacy,sdk37,sdk37v2):
        require(parse_certificate(val)=="a"*64)
    for bad in (sdk37.replace("Number of signers: 1","Number of signers: 2"),
                sdk37.replace("V3.0 Signer: certificate DN","V2 Signer: certificate DN"),
                sdk37.replace("CN=Android Debug, O=Android, C=US","CN=Wrong"),
                sdk37.replace("certificate SHA-256 digest:","public key SHA-256 digest:"),
                sdk37+"\nSigner #2 certificate SHA-256 digest: "+"c"*64,
                sdk37.replace("V3.0 Signer: ","Unknown Signer: "),
                sdk37.replace(": true",": false")):
        try:parse_certificate(bad)
        except ValueError:continue
        raise AssertionError("Unexpected APK signature accepted")
    good=b'<testsuites><testsuite name="foundation" tests="1" failures="0"><testcase name="foundation-1" classname="foundation" status="SUCCESS"/></testsuite></testsuites>'
    check_report(good,"foundation")
    for bad in (good.replace(b"SUCCESS",b"UNKNOWN"),good.replace(b"SUCCESS",b"FAILURE"),good.replace(b" status=\"SUCCESS\"",b""),good.replace(b"failures=\"0\"",b"failures=\"1\""),good.replace(b"tests=\"1\"",b"tests=\"2\""),good.replace(b"</testsuite>",b"<testcase/></testsuite>"),good.replace(b" />",b"/>"),good.replace(b"classname=\"foundation\"",b"classname=\"other\"")):
        if bad==good:continue
        try:check_report(bad,"foundation")
        except (ValueError,ET.ParseError):continue
        raise AssertionError("Rejected test evidence accepted")
    require(len(set(sum(GROUPS.values(),())))==10)
    print("Strict shard reports self-test passed.")
def main():
    if sys.argv[1:]==["--self-test"]:
        self_test();return
    if len(sys.argv)==4 and sys.argv[1]=="--reports":
        reports(Path(sys.argv[2]),sys.argv[3]);print("Exact shard reports accepted.");return
    ctx=context()
    status=local_status()
    if sys.argv[1:]==["--pack"]:
        path=Path("apps/mobile/android/app/build/outputs/apk/release/app-release.apk")
        data=path.read_bytes()
        cert=certificate(path)
        m=apk["manifest"](data,ctx,apk["apk_config"](data,status,os.environ),cert)
        output=Path(os.environ["RUNNER_TEMP"])/apk["name"](ctx)
        output.write_bytes(apk["pack"](data,m))
        emit({"filename":output.name,"certificate":cert})
        print("Exact local-only test APK packed.")
    elif sys.argv[1:]==["--unpack"]:
        artifact_id=int(os.environ["PROOF_ARTIFACT_ID"])
        artifact_digest=os.environ["PROOF_ARTIFACT_DIGEST"]
        cert=os.environ["PROOF_CERTIFICATE"]
        path=Path(os.environ["RUNNER_TEMP"])/"apk-transfer"/apk["name"](ctx)
        data=apk["verify"](path.read_bytes(),metadata(artifact_id),artifact_id,artifact_digest,ctx,status,os.environ,cert)
        output=Path("apps/mobile/android/app/build/outputs/apk/release/app-release.apk")
        output.parent.mkdir(parents=True,exist_ok=True)
        require(not output.exists())
        output.write_bytes(data)
        require(certificate(output)==cert)
        print("Exact local-only test APK verified.")
    else:raise ValueError()
if __name__=="__main__":
    try: main()
    except Exception:raise SystemExit("Local shard evidence refused; values omitted.") from None
