#!/usr/bin/env python3
"""Private recipient-side decrypt/verify of the sanctioned CMS artifact. Never uploads."""
import argparse, hashlib, io, json, mmap, os, re, runpy, shutil, subprocess, sys, tarfile, tempfile, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

FORMAT = "CMS AuthEnvelopedData AES-256-GCM RSA-3072 OAEP-SHA256/MGF1-SHA256"
URL = "https://zoaxysnhxpksiwcyrpco.supabase.co"
VERIFIER = None
ZIP_CODES = frozenset(("ZIP_ENCRYPTED", "ZIP_UNSUPPORTED", "ZIP_DECOMPRESSION", "ZIP_CRC", "ZIP_INVALID", "ZIP_EXPANSION_LIMIT"))


class RecipientFailure(ValueError):
    pass


class PrivateParser(argparse.ArgumentParser):
    def error(self, message):
        raise RecipientFailure("INPUT_INVALID")


def load_verifier():
    # Trusted sibling source may be missing or unreadable. Keep initialization
    # in the guarded CLI and never leak installation paths or traceback text.
    try:
        verifier = runpy.run_path(str(Path(__file__).with_name("verify-android-demo-private.py")))
        failure = verifier.get("VerificationFailure")
        if not isinstance(failure, type) or not issubclass(failure, ValueError):
            raise RecipientFailure("VERIFIER_UNAVAILABLE")
        for name in ("open_apk_zip", "verify_archive_integrity", "verify_signature", "verify_manifest", "verify_zip"):
            if not callable(verifier.get(name)):
                raise RecipientFailure("VERIFIER_UNAVAILABLE")
        return verifier
    except (OSError, ImportError, SyntaxError, RuntimeError, ValueError):
        raise RecipientFailure("VERIFIER_UNAVAILABLE") from None


def safe_diagnostic(exc):
    if isinstance(exc, RecipientFailure):
        code = str(exc)
        if code in ("VERIFIER_UNAVAILABLE", "INPUT_INVALID"):
            return code
    if isinstance(exc, zipfile.BadZipFile):
        return "ZIP_INVALID"
    if VERIFIER is not None and isinstance(exc, VERIFIER["VerificationFailure"]):
        code = str(exc)
        if code in ZIP_CODES:
            return code
    return None


def report_failure(exc):
    code = safe_diagnostic(exc)
    detail = " code=" + code + ";" if code is not None else ""
    print("Private decryption or verification failed;" + detail + " do not transfer output.", file=sys.stderr)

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

# Narrow DER parser for the exact definite-length OpenSSL CMS format produced
# by our trusted workflow. Parse nested AlgorithmIdentifiers, not arbitrary
# occurrences of OIDs in ciphertext, metadata or an unauthenticated receipt.
def der_fields(data, start, stop):
    fields = []
    while start < stop:
        require(len(fields) < 8 and start + 2 <= stop, "Invalid DER structure")
        tag = data[start]
        require(tag & 31 != 31, "Unexpected high-tag DER")
        length = data[start+1]
        cursor = start+2
        if length >= 128:
            width = length & 127
            require(1 <= width <= 4 and cursor+width <= stop and data[cursor] != 0, "Invalid DER length")
            length = int.from_bytes(data[cursor:cursor+width],"big")
            require(length >= 128, "Noncanonical DER length")
            cursor += width
        end = cursor+length
        require(end <= stop, "DER overrun")
        fields.append((tag,cursor,end))
        start=end
    require(start==stop,"DER trailing bytes")
    return fields

def fields(data, item, tags):
    result=der_fields(data,item[1],item[2])
    require([f[0] for f in result]==tags,"Unexpected CMS fields")
    return result

def value(data, item, hex_value):
    require(data[item[1]:item[2]]==bytes.fromhex(hex_value),"Unexpected CMS algorithm or parameter")

def length(item, expected):
    require(item[2]-item[1]==expected,"Unexpected CMS field length")

def verify_cms(data):
    outer=der_fields(data,0,len(data))
    require(len(outer)==1 and outer[0][0]==0x30,"Invalid CMS outer sequence")
    oid, wrapper=fields(data,outer[0],[0x06,0xa0])
    value(data,oid,"2a864886f70d0109100117") # AuthEnvelopedData
    envelope,=fields(data,wrapper,[0x30])
    version, recipients, eci, tag=fields(data,envelope,[0x02,0x31,0x30,0x04])
    value(data,version,"00")
    length(tag,16)
    recipient,=fields(data,recipients,[0x30]) # one KeyTransRecipientInfo
    rv, rid, key_alg, encrypted_key=fields(data,recipient,[0x02,0x30,0x30,0x04])
    value(data,rv,"00")
    fields(data,rid,[0x30,0x02]) # issuer and serial
    length(encrypted_key,384) # RSA-3072
    ko, kp=fields(data,key_alg,[0x06,0x30])
    value(data,ko,"2a864886f70d010107") # RSAES-OAEP
    hash_wrapper, mgf_wrapper=fields(data,kp,[0xa0,0xa1]) # explicit params required; default empty pSource
    hash_alg,=fields(data,hash_wrapper,[0x30])
    hash_oid,=fields(data,hash_alg,[0x06])
    value(data,hash_oid,"608648016503040201") # SHA256
    mgf_alg,=fields(data,mgf_wrapper,[0x30])
    mgf_oid,mgf_hash=fields(data,mgf_alg,[0x06,0x30])
    value(data,mgf_oid,"2a864886f70d010108") # MGF1
    mgf_hash_oid,=fields(data,mgf_hash,[0x06])
    value(data,mgf_hash_oid,"608648016503040201") # SHA256
    content_oid, cipher, ciphertext=fields(data,eci,[0x06,0x30,0x80])
    value(data,content_oid,"2a864886f70d010701") # data
    cipher_oid, params=fields(data,cipher,[0x06,0x30])
    value(data,cipher_oid,"60864801650304012e") # AES256-GCM
    nonce, tag_length=fields(data,params,[0x04,0x02])
    length(nonce,12)
    value(data,tag_length,"10") # 16-byte authentication tag
    require(ciphertext[2]>ciphertext[1],"Empty ciphertext")

def basic_apk(z, abi):
    VERIFIER["verify_archive_integrity"](z)
    names=z.namelist()
    require(len(names)==len(set(names)),"Duplicate APK entry")
    require({"AndroidManifest.xml","classes.dex","assets/index.android.bundle"}<=set(names),"APK is missing required files")
    with z.open("AndroidManifest.xml") as manifest:
        require(manifest.read(4)==bytes.fromhex("03000800"),"Not binary Android manifest")
    actual={n.split("/")[1] for n in names if n.startswith("lib/") and n.endswith(".so") and len(n.split("/"))==3}
    require(actual=={abi},"Actual native ABI differs")

def independently_verify_apk(apk,e,a):
    with VERIFIER["open_apk_zip"](apk) as z:
        basic_apk(z,a.abi)
    sig=subprocess.check_output([str(a.apksigner),"verify","--verbose","--print-certs",str(apk)],stderr=subprocess.DEVNULL,text=True)
    manifest=subprocess.check_output([str(a.apkanalyzer),"manifest","print",str(apk)],stderr=subprocess.DEVNULL,text=True)
    verifier=VERIFIER
    signature=verifier["verify_signature"](sig,checked_by_apksigner=True)
    require(signature==e.get("certificateSha256"),"Actual APK signer differs from evidence")
    parsed=verifier["verify_manifest"](manifest)
    require(all(parsed[k]==e.get(k) for k in parsed),"Actual manifest differs from evidence")
    public_key=os.environ.get("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY","")
    require(re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+",public_key) is not None,"Expected public key unavailable")
    fonts=a.source_root/"packages/ui/assets/fonts"
    with VERIFIER["open_apk_zip"](apk) as z:
        actual=verifier["verify_zip"](z,lambda f:(fonts/f).read_bytes(),[a.abi],public_key.encode("ascii"))
    require(all(actual[k]==e.get(k) for k in actual),"Actual APK contents differ from evidence")
    require(e.get("package")==parsed["package"],"Actual APK package mismatch")

def self_test():
    # Local in-memory OpenSSL fixtures; no APK creation or external access.
    def fd_bytes(name,data):
        fd=os.memfd_create(name)
        os.write(fd,data); os.lseek(fd,0,os.SEEK_SET)
        return fd
    key=subprocess.check_output(["openssl","genpkey","-algorithm","RSA","-pkeyopt","rsa_keygen_bits:3072"],stderr=subprocess.DEVNULL)
    kfd=fd_bytes("synthetic-key",key)
    try:
        cert=subprocess.check_output(["openssl","req","-new","-x509","-sha256","-days","1","-subj","/CN=synthetic","-key",f"/proc/self/fd/{kfd}"],pass_fds=(kfd,),stderr=subprocess.DEVNULL)
        cfd=fd_bytes("synthetic-cert",cert)
        try:
            def encrypt(cipher,sha,mgf):
                os.lseek(cfd,0,os.SEEK_SET)
                return subprocess.check_output(["openssl","cms","-encrypt","-binary",cipher,"-outform","DER","-recip",f"/proc/self/fd/{cfd}","-keyopt","rsa_padding_mode:oaep","-keyopt",f"rsa_oaep_md:{sha}","-keyopt",f"rsa_mgf1_md:{mgf}"],input=b"synthetic only",pass_fds=(cfd,),stderr=subprocess.DEVNULL)
            good=encrypt("-aes-256-gcm","sha256","sha256")
            verify_cms(good)
            negatives=[encrypt("-aes-256-cbc","sha256","sha256"),encrypt("-aes-256-gcm","sha1","sha256"),encrypt("-aes-256-gcm","sha256","sha1"),encrypt("-aes-128-gcm","sha256","sha256"),good+b"trailing",good[:-1]]
            for n in negatives:
                try:
                    verify_cms(n)
                except ValueError:
                    continue
                raise AssertionError("CMS negative accepted")
            print("CMS DER: real GCM/OAEP-SHA256 accepted; six negatives rejected (CBC, wrong OAEP, wrong MGF, wrong cipher, trailing, truncated).")
        finally:
            os.close(cfd)
    finally:
        os.close(kfd)
    def archive(entries):
        mem=io.BytesIO()
        with zipfile.ZipFile(mem,"w") as z:
            for k,v in entries.items(): z.writestr(k,v)
        return zipfile.ZipFile(mem)
    entries={"AndroidManifest.xml":bytes.fromhex("03000800"),"classes.dex":b"synthetic","assets/index.android.bundle":b"synthetic","lib/arm64-v8a/libreactnative.so":b"synthetic"}
    with archive(entries) as z: basic_apk(z,"arm64-v8a")
    for e in [{k:v for k,v in entries.items() if k!="AndroidManifest.xml"},{**entries,"AndroidManifest.xml":b"not android"},{**entries,"AndroidManifest.xml":bytes.fromhex("030008")},{**entries,"lib/x86_64/libreactnative.so":b"wrong abi"}]:
        try:
            with archive(e) as z: basic_apk(z,"arm64-v8a")
        except ValueError: continue
        raise AssertionError("APK negative accepted")
    try:
        with zipfile.ZipFile(io.BytesIO(b"not an apk")) as z: basic_apk(z,"arm64-v8a")
    except zipfile.BadZipFile: pass
    else: raise AssertionError("Non-ZIP accepted")
    sentinel = "synthetic-private-archive-entry"
    with archive({**entries, sentinel:b"synthetic"}) as z:
        raw = bytearray(z.fp.getvalue())
        entry = z.getinfo(sentinel)
        central = raw.index(b"PK\x01\x02", entry.header_offset)
        while raw[central+46:central+46+len(sentinel)] != sentinel.encode():
            central = raw.index(b"PK\x01\x02", central+4)
        raw[entry.header_offset+6] |= 1
        raw[central+8] |= 1
    try:
        with VERIFIER["open_apk_zip"](io.BytesIO(raw)) as z:
            basic_apk(z,"arm64-v8a")
    except ValueError as exc:
        require(str(exc)=="ZIP_ENCRYPTED" and sentinel not in str(exc),"Unexpected recipient diagnostic")
    else:
        raise AssertionError("Encrypted APK fixture accepted")
    require(safe_diagnostic(VERIFIER["VerificationFailure"]("ZIP_ENCRYPTED"))=="ZIP_ENCRYPTED","ZIP diagnostic dropped")
    require(safe_diagnostic(VERIFIER["VerificationFailure"]("synthetic-private-data")) is None,"Untrusted category leaked")
    require(safe_diagnostic(VERIFIER["VerificationFailure"]("ZIP_EXPANSION_LIMIT"))=="ZIP_EXPANSION_LIMIT","Budget category dropped")
    require(safe_diagnostic(ValueError("ZIP_ENCRYPTED")) is None,"Untrusted exception accepted as category")
    require(safe_diagnostic(RecipientFailure("synthetic-private-data")) is None,"Untrusted recipient detail leaked")
    with tempfile.TemporaryDirectory(prefix="synthetic-private-path-") as tmp:
        lonely = Path(tmp) / "synthetic-private-recipient.py"
        shutil.copyfile(__file__, lonely)
        child = subprocess.run([sys.executable, str(lonely), "--self-test"], capture_output=True, text=True)
        require(child.returncode==1 and child.stdout=="" and child.stderr==
                "Private decryption or verification failed; code=VERIFIER_UNAVAILABLE; do not transfer output.\n",
                "Missing verifier CLI diagnostic leaked")
        child = subprocess.run([sys.executable, __file__, "--synthetic-private-argument"], capture_output=True, text=True)
        require(child.returncode==1 and child.stdout=="" and child.stderr==
                "Private decryption or verification failed; code=INPUT_INVALID; do not transfer output.\n",
                "Invalid argument CLI diagnostic leaked")
    print("Recipient CLI: missing verifier and invalid argument rejected without paths or argument text.")
    print("APK structure: one synthetic fixture accepted; six negative fixtures rejected. No real APK or signature verification claimed.")

def main():
    global VERIFIER
    VERIFIER = load_verifier()
    if sys.argv[1:]==["--self-test"]:
        self_test()
        return
    p=PrivateParser()
    p.add_argument("--cms",required=True,type=Path)
    p.add_argument("--receipt",required=True,type=Path)
    p.add_argument("--cert",required=True,type=Path)
    p.add_argument("--key",required=True,type=Path)
    p.add_argument("--sha",required=True)
    p.add_argument("--abi",required=True,choices=("arm64-v8a","armeabi-v7a","x86_64","x86"))
    p.add_argument("--foundation-run-id",required=True)
    p.add_argument("--out",required=True,type=Path)
    p.add_argument("--apksigner",required=True,type=Path)
    p.add_argument("--apkanalyzer",required=True,type=Path)
    p.add_argument("--source-root",required=True,type=Path)
    a=p.parse_args()
    require(re.fullmatch("[a-f0-9]{40}",a.sha) and re.fullmatch("[1-9][0-9]*",a.foundation_run_id), "Invalid expected build identity")
    require(not a.out.exists() and a.out.parent.is_dir(), "Use a new private output directory")
    require(all(x.is_file() and os.access(x,os.X_OK) for x in (a.apksigner,a.apkanalyzer)),"Independent APK tools unavailable")
    require(subprocess.check_output(["git","-C",str(a.source_root),"rev-parse","HEAD"],text=True,stderr=subprocess.DEVNULL).strip()==a.sha,"Font source checkout differs from approved SHA")
    require(a.receipt.stat().st_size < 65536, "Oversized receipt")
    r=json.loads(a.receipt.read_text(encoding="utf-8"))
    require(isinstance(r, dict), "Invalid receipt object")
    require(r.get("format")==FORMAT and r.get("sha")==a.sha and r.get("abi")==a.abi and r.get("foundationRunId")==a.foundation_run_id, "Receipt identity mismatch")
    require(r.get("ciphertextBytes")==a.cms.stat().st_size and r.get("ciphertextSha256")==digest(a.cms), "Ciphertext digest or size mismatch")
    require(0<a.cms.stat().st_size < 520*1024*1024, "Invalid ciphertext size")
    with a.cms.open("rb") as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as data:
        verify_cms(data)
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
        require(isinstance(e, dict), "Invalid evidence object")
        evidence_valid(e,a.sha,a.abi,apk)
        independently_verify_apk(apk,e,a)
        a.out.mkdir(mode=0o700)
        shutil.move(apk,a.out/name)
        shutil.move(evidence,a.out/"evidence.json")
    print("Ciphertext integrity, recipient, authenticated decrypt, safe tar, SHA/ABI, APK digest, actual signature and manifest verified. Physical execution still pending.")
if __name__=="__main__":
    try:
        main()
    except (ValueError, TypeError, KeyError, OSError, tarfile.TarError, zipfile.BadZipFile, ET.ParseError, subprocess.CalledProcessError, EOFError, OverflowError, RecursionError) as exc:
        report_failure(exc)
        sys.exit(1)
    except Exception:
        # At the CLI boundary only: unexpected internal errors must still fail
        # loudly and closed, but no raw traceback/paths from private artifacts.
        print("Private decryption or verification failed; code=INTERNAL_ERROR; do not transfer output.",file=sys.stderr)
        sys.exit(1)
