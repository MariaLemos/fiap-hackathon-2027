#!/usr/bin/env python3
"""Offline verification; never reads or prints provider credentials, never uploads."""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import re
import sys
import struct
import subprocess
import tempfile
import zlib
import xml.etree.ElementTree as ET
import zipfile

NS = "{http://schemas.android.com/apk/res/android}"
PROJECT_URL = b"https://zoaxysnhxpksiwcyrpco.supabase.co"
PACKAGE = "com.hackathon2027.app"
FONTS = ("Manrope_400Regular.ttf", "Manrope_700Bold.ttf")
ALLOWED_ABIS = {"arm64-v8a", "armeabi-v7a", "x86_64", "x86"}


class VerificationFailure(ValueError):
    """Fixed source-defined categories only, never untrusted archive contents."""


def require(condition, code):
    if not condition:
        raise VerificationFailure(code)


def diagnostic_code(exc):
    # Match exact allowlisted fixed categories rather than interpolating exceptions.
    allowed = {
        "MANIFEST_PACKAGE",
        "MANIFEST_APPLICATION",
        "MANIFEST_CLEARTEXT",
        "MANIFEST_DEBUGGABLE",
        "MANIFEST_NETWORK_CONFIG",
        "MANIFEST_TEST_ONLY",
        "MANIFEST_MIN_SDK",
        "ZIP_DUPLICATE",
        "ZIP_SMOKE_CONFIG",
        "ABI_REQUEST",
        "ABI_CONTENT",
        "ABI_REACT_NATIVE",
        "BUNDLE_MISSING",
        "BUNDLE_DEMO_CONFIG",
        "BUNDLE_SMOKE_CONFIG",
        "FONT_CONTENT",
        "SIGNATURE_NOT_CHECKED",
        "SIGNATURE_CERTIFICATE",
        "SIGNATURE_SCHEME",
        "INPUT_REQUIRED",
        "INPUT_SHA",
        "INPUT_DEMO_PUBLIC_KEY",
        "MANIFEST_TARGET_SDK", "ZIP_CRC", "FONT_MISSING",
        "ZIP_ENCRYPTED", "ZIP_UNSUPPORTED", "ZIP_DECOMPRESSION", "ZIP_INVALID", "ZIP_EXPANSION_LIMIT",
        "FONT_SOURCE_UNAVAILABLE", "BUNDLE_URL", "BUNDLE_PUBLIC_KEY",
    }
    if isinstance(exc, VerificationFailure) and str(exc) in allowed:
        return str(exc)
    if isinstance(exc, ET.ParseError):
        return "MANIFEST_XML"
    if isinstance(exc, zipfile.BadZipFile):
        return "ZIP_INVALID"
    if isinstance(exc, KeyError):
        return "ZIP_ENTRY_MISSING"
    if isinstance(exc, OSError):
        return "LOCAL_IO"
    return "VERIFIER_INVALID_INPUT"


def open_apk_zip(source):
    # zipfile can raise format-dependent exceptions before an archive exists.
    try:
        return zipfile.ZipFile(source)
    except (NotImplementedError, struct.error):
        raise VerificationFailure("ZIP_UNSUPPORTED") from None


ZIP_CHUNK = 1024 * 1024
# Academic demo transport permits <512 MiB compressed. Independent expansion
# budget leaves generous headroom over the expected single-ABI app while
# preventing an untrusted declared size from authorizing arbitrary work.
MAX_ZIP_ENTRY = 512 * 1024 * 1024
MAX_ZIP_TOTAL = 2 * 1024 * 1024 * 1024


def expansion_entries(z, entry_limit=MAX_ZIP_ENTRY, total_limit=MAX_ZIP_TOTAL):
    entries = z.infolist()
    total = 0
    for entry in entries:
        require(0 <= entry.file_size <= entry_limit, "ZIP_EXPANSION_LIMIT")
        total += entry.file_size
        require(total <= total_limit, "ZIP_EXPANSION_LIMIT")
    return entries


def verify_member_data(z, entry, entry_limit, remaining_budget):
    # zipfile already resolves ZIP64 central metadata/offsets and validates
    # local filename, header, and overlapping entries on open. Do not parse
    # central directory, extras, or optional data descriptors again.
    fp = z.fp
    fp.seek(entry.header_offset)
    header = fp.read(30)
    require(len(header) == 30 and header[:4] == b"PK\x03\x04", "ZIP_INVALID")
    local_flags, local_method = struct.unpack_from("<HH", header, 6)
    require(not (local_flags & (1 | 64)), "ZIP_ENCRYPTED")
    require(local_flags == entry.flag_bits and local_method == entry.compress_type, "ZIP_INVALID")
    name_len, extra_len = struct.unpack_from("<HH", header, 26)
    with z.open(entry):
        pass  # Standard library local name and overlap checks, no decompression.
    fp.seek(entry.header_offset + 30 + name_len + extra_len)
    remaining = entry.compress_size
    total = crc = 0
    decoder = zlib.decompressobj(-15) if entry.compress_type == zipfile.ZIP_DEFLATED else None

    def account(data):
        nonlocal total, crc
        total += len(data)
        require(total <= entry_limit and total <= remaining_budget, "ZIP_EXPANSION_LIMIT")
        require(total <= entry.file_size, "ZIP_DECOMPRESSION")
        crc = zlib.crc32(data, crc)

    while remaining:
        chunk = fp.read(min(remaining, ZIP_CHUNK))
        require(bool(chunk), "ZIP_INVALID")
        remaining -= len(chunk)
        if decoder is None:
            account(chunk)
        else:
            require(not decoder.eof, "ZIP_DECOMPRESSION")
            while chunk:
                out = decoder.decompress(chunk, ZIP_CHUNK)
                account(out)
                tail = decoder.unconsumed_tail
                require(not decoder.unused_data, "ZIP_DECOMPRESSION")
                require(len(tail) < len(chunk) or bool(out), "ZIP_DECOMPRESSION")
                chunk = tail
    if decoder is not None:
        # A max_length-limited call may leave output buffered after consuming
        # the final input. Drain in bounded chunks, never unbounded flush().
        while not decoder.eof:
            out = decoder.decompress(b"", ZIP_CHUNK)
            if not out:
                break
            account(out)
        require(decoder.eof and not decoder.unused_data and not decoder.unconsumed_tail, "ZIP_DECOMPRESSION")
    require(total == entry.file_size and crc == entry.CRC, "ZIP_CRC")
    return total


def verify_archive_integrity(z, entry_limit=MAX_ZIP_ENTRY, total_limit=MAX_ZIP_TOTAL):
    # APKs contain STORED and DEFLATED entries, never password-encrypted members.
    # zipfile.testzip alone can accept local-only encrypted flags and incomplete
    # DEFLATE streams with matching length/CRC. Stream raw payload exactly once.
    entries = expansion_entries(z, entry_limit, total_limit)
    remaining_budget = total_limit
    for entry in entries:
        require(not (entry.flag_bits & (1 | 64)), "ZIP_ENCRYPTED")
        require(not (entry.flag_bits & 32), "ZIP_UNSUPPORTED")
        require(entry.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED), "ZIP_UNSUPPORTED")
        try:
            remaining_budget -= verify_member_data(z, entry, entry_limit, remaining_budget)
        except (zlib.error, EOFError, struct.error):
            raise VerificationFailure("ZIP_DECOMPRESSION") from None
        except (NotImplementedError, RuntimeError):
            raise VerificationFailure("ZIP_UNSUPPORTED") from None


def verify_manifest(data):
    m = ET.fromstring(data)
    require(m.tag == "manifest" and m.get("package") == PACKAGE, "MANIFEST_PACKAGE")
    app = m.find("application")
    require(app is not None, "MANIFEST_APPLICATION")
    require(app.get(NS + "usesCleartextTraffic", "false").lower() == "false", "MANIFEST_CLEARTEXT")
    require(app.get(NS + "debuggable", "false").lower() == "false", "MANIFEST_DEBUGGABLE")
    # Do not accept any custom network config without human review; no local smoke exception.
    require(app.get(NS + "networkSecurityConfig") is None, "MANIFEST_NETWORK_CONFIG")
    require(m.get(NS + "testOnly", "false").lower() == "false" and app.get(NS + "testOnly", "false").lower() == "false", "MANIFEST_TEST_ONLY")
    uses_sdk = m.find("uses-sdk")
    require(uses_sdk is not None and (uses_sdk.get(NS + "minSdkVersion") or "").isdigit(), "MANIFEST_MIN_SDK")
    require(uses_sdk.get(NS + "targetSdkVersion") == "36", "MANIFEST_TARGET_SDK")
    return {"package": PACKAGE, "minSdk": int(uses_sdk.get(NS + "minSdkVersion")), "targetSdk": 36, "versionName": m.get(NS + "versionName"), "versionCode": m.get(NS + "versionCode")}


def verify_bundle(z, public_key, chunk_size=ZIP_CHUNK):
    # Hash the whole bytecode while matching literals even across chunk boundaries.
    patterns = (PROJECT_URL, public_key, b"@xml/crescedia_smoke_network")
    found = [False] * len(patterns)
    overlap = max(map(len, patterns)) - 1
    tail = b""
    digest = hashlib.sha256()
    with z.open("assets/index.android.bundle") as stream:
        while chunk := stream.read(chunk_size):
            digest.update(chunk)
            window = tail + chunk
            for i, pattern in enumerate(patterns):
                found[i] = found[i] or pattern in window
            tail = window[-overlap:] if overlap else b""
    require(found[0], "BUNDLE_URL")
    require(found[1], "BUNDLE_PUBLIC_KEY")
    require(not found[2], "BUNDLE_SMOKE_CONFIG")
    return digest.hexdigest()


def verify_zip(z, font_source, abis, public_key):
    expansion_entries(z)
    names = z.namelist()
    require(len(names) == len(set(names)), "ZIP_DUPLICATE")
    require(not any("crescedia_smoke_network" in name for name in names), "ZIP_SMOKE_CONFIG")
    require(set(abis) and set(abis) <= ALLOWED_ABIS and len(abis) == len(set(abis)), "ABI_REQUEST")
    actual = {n.split("/")[1] for n in names if n.startswith("lib/") and n.endswith(".so") and len(n.split("/")) == 3}
    require(actual == set(abis), "ABI_CONTENT")
    for abi in abis:
        require(any(n.startswith(f"lib/{abi}/") and n.endswith(".so") and "reactnative" in n for n in names), "ABI_REACT_NATIVE")
    require("assets/index.android.bundle" in names, "BUNDLE_MISSING")
    bundle_digest = verify_bundle(z, public_key)
    hashes = {}
    for font in FONTS:
        name = "assets/fonts/" + font
        require(name in names, "FONT_MISSING")
        try:
            expected = font_source(font)
        except OSError:
            raise VerificationFailure("FONT_SOURCE_UNAVAILABLE") from None
        require(z.getinfo(name).file_size == len(expected), "FONT_CONTENT")
        with z.open(name) as stream:
            packaged = stream.read(len(expected)+1)
        require(packaged == expected, "FONT_CONTENT")
        hashes[font] = hashlib.sha256(packaged).hexdigest()
    return {"abis": sorted(actual), "embeddedBundleSha256": bundle_digest, "fontSha256": hashes}


def verify_signature(s, *, checked_by_apksigner):
    require(checked_by_apksigner, "SIGNATURE_NOT_CHECKED")
    # Build-tools 37 reports scheme-specific signer labels; older apksigner
    # reports an indexed signer. Match the DN and certificate (not public key)
    # digest on exactly the same single, supported signer label.
    digests = re.findall(r"^(.+?)certificate SHA-256 digest:[ \t]*([a-fA-F0-9]{64})[ \t]*$", s, re.M)
    names = re.findall(r"^(.+?)certificate DN:[ \t]*(.*)$", s, re.M)
    counts = re.findall(r"^Number of signers:[ \t]*(.*)$", s, re.M)
    require(not counts or counts == ["1"], "SIGNATURE_CERTIFICATE")
    require(len(digests) == 1 and len(names) == 1, "SIGNATURE_CERTIFICATE")
    label, digest = digests[0]
    require(label in ("Signer #1 ", "V2 Signer: ", "V3.0 Signer: ") and
            names[0] == (label, "CN=CresceDia Academic Demo"), "SIGNATURE_CERTIFICATE")
    require(re.search(r"Verified using v[23] scheme.*:\s*true", s) is not None, "SIGNATURE_SCHEME")
    return digest.lower()


def self_test():
    manifest = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.hackathon2027.app" android:versionName="0.0.0" android:versionCode="1"><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/><application android:usesCleartextTraffic="false"/></manifest>'
    require(verify_manifest(manifest)["minSdk"] == 24 and verify_manifest(manifest)["targetSdk"] == 36, "Manifest positive")
    signature = "Verified using v2 scheme (APK Signature Scheme v2): true\nSigner #1 certificate DN: CN=CresceDia Academic Demo\nSigner #1 certificate SHA-256 digest: " + "a" * 64
    require(verify_signature(signature, checked_by_apksigner=True) == "a" * 64, "Legacy signature format positive")
    sdk37_v3 = ("Verified using v3 scheme (APK Signature Scheme v3): true\nNumber of signers: 1\n"
                "V3.0 Signer: certificate DN: CN=CresceDia Academic Demo\n"
                "V3.0 Signer: certificate SHA-256 digest: " + "A" * 64 + "\n"
                "V3.0 Signer: public key SHA-256 digest: " + "b" * 64)
    sdk37_v2 = sdk37_v3.replace("v3 scheme (APK Signature Scheme v3)", "v2 scheme (APK Signature Scheme v2)").replace("V3.0 Signer: ", "V2 Signer: ")
    for fixture in (sdk37_v3, sdk37_v2):
        require(verify_signature(fixture, checked_by_apksigner=True) == "a" * 64, "SDK37 signature format positive")
    for fixture in (
        sdk37_v3.replace("Number of signers: 1", "Number of signers: 2"),
        sdk37_v3.replace("V3.0 Signer: certificate DN", "V2 Signer: certificate DN"),
        sdk37_v3.replace("CN=CresceDia Academic Demo", "CN=CresceDia Academic Demo unexpected"),
        sdk37_v3.replace("certificate SHA-256 digest:", "public key SHA-256 digest:"),
        sdk37_v3 + "\nSigner #2 certificate SHA-256 digest: " + "c" * 64,
        sdk37_v3.replace("V3.0 Signer: ", "Unknown Signer: "),
        sdk37_v3.replace(": true", ": false"),
    ):
        try:
            verify_signature(fixture, checked_by_apksigner=True)
        except VerificationFailure:
            pass
        else:
            raise AssertionError("Unexpected signature accepted")

    key = b"sb_publishable_synthetic"
    fonts = {f: f.encode() for f in FONTS}
    def make_zip(overrides=None, remove=()):
        entries = {"lib/arm64-v8a/libreactnative.so": b"fixture", "assets/index.android.bundle": PROJECT_URL + b" " + key}
        entries.update({"assets/fonts/" + f: data for f, data in fonts.items()})
        entries.update(overrides or {})
        for name in remove:
            del entries[name]
        b = io.BytesIO()
        with zipfile.ZipFile(b, "w") as z:
            for n, data in entries.items():
                z.writestr(n, data)
        return zipfile.ZipFile(b)
    with make_zip() as z:
        require(verify_zip(z, fonts.__getitem__, ["arm64-v8a"], key)["abis"] == ["arm64-v8a"], "ZIP positive")
    with make_zip() as z:
        original = z.read("assets/index.android.bundle")
        require(verify_bundle(z,key,chunk_size=7)==hashlib.sha256(original).hexdigest(),"Chunk boundary matching failed")
    repeated = PROJECT_URL+b" "+key+b" "+PROJECT_URL+b" "+key
    with make_zip({"assets/index.android.bundle": repeated}) as z:
        require(verify_bundle(z,key,chunk_size=7)==hashlib.sha256(repeated).hexdigest(),"Repeated marker hash mismatch")
    for blob,code in ((PROJECT_URL, "BUNDLE_PUBLIC_KEY"),(key,"BUNDLE_URL")):
        with make_zip({"assets/index.android.bundle":blob}) as z:
            try:
                verify_bundle(z,key,chunk_size=7)
            except VerificationFailure as exc:
                require(str(exc)==code,"Missing marker diagnostic mismatch")
            else:
                raise AssertionError("Missing marker accepted")
    with make_zip({"assets/index.android.bundle": PROJECT_URL+b" "+key+b" @xml/crescedia_smoke_network"}) as z:
        try:
            verify_bundle(z,key,chunk_size=7)
        except VerificationFailure as exc:
            require(str(exc)=="BUNDLE_SMOKE_CONFIG","Unexpected boundary diagnostic")
        else:
            raise AssertionError("Cross-chunk smoke marker accepted")
    def check_zip(overrides=None, remove=()):
        with make_zip(overrides, remove) as z:
            verify_zip(z, fonts.__getitem__, ["arm64-v8a"], key)
    negatives = [
        lambda: verify_manifest(manifest.replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"')),
        lambda: verify_manifest(manifest.replace('<application ', '<application android:networkSecurityConfig="@xml/custom" ')),
        lambda: verify_manifest(manifest.replace(PACKAGE, "com.other")),
        lambda: verify_manifest(manifest.replace('targetSdkVersion="36"', 'targetSdkVersion="27"')),
        lambda: verify_manifest(manifest.replace(' android:targetSdkVersion="36"', "")),
        lambda: verify_manifest(manifest.replace('<application ', '<application android:debuggable="true" ')),
        lambda: verify_signature(signature, checked_by_apksigner=False),
        lambda: verify_signature(signature.replace("CN=CresceDia Academic Demo", "CN=Android Debug"), checked_by_apksigner=True),
        lambda: check_zip({"lib/x86_64/libreactnative.so": b"x"}),
        lambda: check_zip({"assets/index.android.bundle": b"http://10.0.2.2:54321 " + key}),
        lambda: check_zip({"res/xml/crescedia_smoke_network.xml": b"x"}),
        lambda: check_zip({"assets/fonts/" + FONTS[0]: b"wrong"}),
        lambda: check_zip({"assets/fonts/" + FONTS[0]: b"x"*len(fonts[FONTS[0]])}),
        lambda: check_zip(remove=("assets/index.android.bundle",)),
        lambda: check_zip(remove=("assets/fonts/" + FONTS[0],)),
        lambda: check_zip({"assets/index.android.bundle": PROJECT_URL + b" wrong"}),
    ]
    for f in negatives:
        try:
            f()
        except (ValueError, KeyError):
            continue
        raise AssertionError("Negative fixture accepted")
    def missing_font(name):
        raise OSError("synthetic-private-font-path")
    with make_zip() as z:
        try:
            verify_zip(z,missing_font,["arm64-v8a"],key)
        except VerificationFailure as exc:
            require(str(exc)=="FONT_SOURCE_UNAVAILABLE","Source font diagnostic mismatch")
        else:
            raise AssertionError("Unavailable source font accepted")
    require(diagnostic_code(VerificationFailure("BUNDLE_URL")) == "BUNDLE_URL", "Diagnostic code lost")
    require(diagnostic_code(VerificationFailure("sensitive-input")) == "VERIFIER_INVALID_INPUT", "Untrusted diagnostic leaked")
    require(diagnostic_code(KeyError("sensitive-input")) == "ZIP_ENTRY_MISSING", "Untrusted filename leaked")
    require(diagnostic_code(OSError("sensitive-input")) == "LOCAL_IO", "Untrusted IO text leaked")
    # Use the program's actual CLI path for format errors, including untrusted
    # names and paths; no test fixture is an installed or executable APK.
    sentinel = "synthetic-private-archive-entry"
    mem = io.BytesIO()
    with zipfile.ZipFile(mem, "w") as z:
        z.writestr(sentinel, b"synthetic-content")
    base = mem.getvalue()
    central = base.index(b"PK\x01\x02")
    data_start = 30 + len(sentinel)
    def mutate(offsets):
        out = bytearray(base)
        for offset, value in offsets:
            out[offset] = value
        return bytes(out)
    cases = [
        (base, None),
        (mutate([(6, 1), (central + 8, 1)]), "ZIP_ENCRYPTED"),
        (mutate([(6, 1)]), "ZIP_ENCRYPTED"),
        (mutate([(6, 8)]), "ZIP_INVALID"),
        (mutate([(8, 8)]), "ZIP_INVALID"),
        (mutate([(6, 64), (central + 8, 64)]), "ZIP_ENCRYPTED"),
        (mutate([(6, 32), (central + 8, 32)]), "ZIP_UNSUPPORTED"),
        (mutate([(8, 99), (central + 10, 99)]), "ZIP_UNSUPPORTED"),
        (mutate([(central + 6, 255)]), "ZIP_UNSUPPORTED"),
        (mutate([(data_start, 0)]), "ZIP_CRC"),
        (b"not-a-zip", "ZIP_INVALID"),
    ]
    compressed = io.BytesIO()
    with zipfile.ZipFile(compressed, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(sentinel, b"A" * 100)
    bad_deflate = bytearray(compressed.getvalue())
    bad_deflate[data_start] = 7  # invalid DEFLATE block type 3
    cases.append((bytes(bad_deflate), "ZIP_DECOMPRESSION"))
    incomplete = bytearray(compressed.getvalue())
    require(bool(incomplete[data_start] & 1), "Expected one final synthetic DEFLATE block")
    incomplete[data_start] &= ~1
    # Python's testzip accepts this, despite missing final block marker.
    with zipfile.ZipFile(io.BytesIO(incomplete)) as z:
        require(z.testzip() is None, "Fixture no longer exercises incomplete stream")
    cases.append((bytes(incomplete), "ZIP_DECOMPRESSION"))
    # Local ZIP64 and streaming data-descriptor positives; no custom parser.
    class NonSeekable(io.BytesIO):
        def seekable(self): return False
        def seek(self, *args): raise OSError("synthetic nonseekable")
    for container in (io.BytesIO(), NonSeekable()):
        with zipfile.ZipFile(container,"w",compression=zipfile.ZIP_DEFLATED) as z:
            with z.open(sentinel,"w",force_zip64=True) as member:
                member.write(b"A" * (3 * ZIP_CHUNK + 1))
        cases.append((container.getvalue(), None))
    # Exercise central directory ZIP64 resolution (small synthetic data via
    # the standard writer's limit, restored immediately).
    old_limit = zipfile.ZIP64_LIMIT
    try:
        zipfile.ZIP64_LIMIT = 128
        central64 = io.BytesIO()
        with zipfile.ZipFile(central64,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr(sentinel,b"A"*1000)
    finally:
        zipfile.ZIP64_LIMIT = old_limit
    cases.append((central64.getvalue(),None))
    # Deflated true output larger than central uncompressed size and CRC.
    # zipfile may truncate output to the claimed size; streaming must not.
    wrong_size = bytearray(compressed.getvalue())
    cd = wrong_size.index(b"PK\x01\x02")
    struct.pack_into("<I",wrong_size,cd+24,99)
    struct.pack_into("<I",wrong_size,cd+16,zlib.crc32(b"A"*99))
    cases.append((bytes(wrong_size),"ZIP_DECOMPRESSION"))
    too_large = bytearray(compressed.getvalue())
    hdr = too_large.index(b"PK\x01\x02")
    struct.pack_into("<I",too_large,hdr+24,MAX_ZIP_ENTRY+1)
    cases.append((bytes(too_large),"ZIP_EXPANSION_LIMIT"))
    aggregate = io.BytesIO()
    with zipfile.ZipFile(aggregate,"w",compression=zipfile.ZIP_DEFLATED) as z:
        for i in range(5):
            z.writestr(sentinel+str(i),b"A")
    many = bytearray(aggregate.getvalue())
    pos=0
    for _ in range(5):
        pos=many.index(b"PK\x01\x02",pos)
        struct.pack_into("<I",many,pos+24,MAX_ZIP_ENTRY)
        pos+=4
    cases.append((bytes(many),"ZIP_EXPANSION_LIMIT"))
    # Reduced independent budget tests: exact boundary passes; preflight
    # entry and aggregate reject before expanding, and actual count aborts
    # when malicious declared size under test bypasses the preflight alone.
    with zipfile.ZipFile(io.BytesIO(compressed.getvalue())) as z:
        verify_archive_integrity(z,entry_limit=100,total_limit=100)
        for fn in (lambda: verify_archive_integrity(z,entry_limit=99,total_limit=100),
                   lambda: verify_archive_integrity(z,entry_limit=100,total_limit=99),
                   lambda: verify_member_data(z,z.infolist()[0],99,100),
                   lambda: verify_member_data(z,z.infolist()[0],100,99)):
            try:
                fn()
            except VerificationFailure as exc:
                require(str(exc)=="ZIP_EXPANSION_LIMIT","Expansion budget category mismatch")
            else:
                raise AssertionError("Expansion budget exceeded without rejection")
    with tempfile.TemporaryDirectory(prefix="synthetic-private-path-") as tmp:
        tmp = Path(tmp)
        mf, sig, pkg, out = (tmp / n for n in ("manifest", "signature", "synthetic-private.apk", "output"))
        mf.write_text(manifest)
        sig.write_text(signature)
        for raw, expected in cases:
            pkg.write_bytes(raw)
            if expected is None:
                with open_apk_zip(pkg) as z:
                    verify_archive_integrity(z)
                continue
            result = subprocess.run([sys.executable, __file__, "--apk", str(pkg), "--manifest", str(mf),
                "--signature", str(sig), "--root", str(tmp), "--sha", "a"*40, "--abis", "arm64-v8a",
                "--output", str(out)], env={"EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY":"sb_publishable_synthetic"},
                text=True, capture_output=True)
            require(result.returncode == 1 and result.stdout == "" and result.stderr == "APK verification failed; code=" + expected + "\n", "CLI ZIP diagnostic mismatch")
            require(not out.exists(), "Rejected input emitted evidence")
    print(f"ZIP format guards: {sum(code is None for _,code in cases)} positives and {sum(code is not None for _,code in cases)} CLI negatives passed without filename/path leakage.")
    print(f"Offline verifier: 3 positive groups, {len(negatives)} negative fixtures passed; no real APK was tested.")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--self-test", action="store_true")
    for n in ("apk", "manifest", "signature", "root", "sha", "abis", "output"):
        p.add_argument("--" + n)
    a = p.parse_args()
    if a.self_test:
        self_test()
        return
    require(all(getattr(a, n) for n in ("apk", "manifest", "signature", "root", "sha", "abis", "output")), "INPUT_REQUIRED")
    require(re.fullmatch(r"[a-f0-9]{40}", a.sha) is not None, "INPUT_SHA")
    public_key = os.environ.get("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "")
    require(re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", public_key) is not None, "INPUT_DEMO_PUBLIC_KEY")
    apk = Path(a.apk)
    fonts = Path(a.root, "packages/ui/assets/fonts")
    evidence = verify_manifest(Path(a.manifest).read_text(encoding="utf-8"))
    with open_apk_zip(apk) as z:
        verify_archive_integrity(z)
        evidence.update(verify_zip(z, lambda f: (fonts / f).read_bytes(), a.abis.split(","), public_key.encode("ascii")))
    evidence.update({
        "sha": a.sha,
        "apkSha256": hashlib.file_digest(apk.open("rb"), "sha256").hexdigest(),
        "apkBytes": apk.stat().st_size,
        "backend": PROJECT_URL.decode("ascii"),
        "certificateSha256": verify_signature(Path(a.signature).read_text(encoding="utf-8"), checked_by_apksigner=True),
        "physicalDeviceValidated": False,
        "signing": "ephemeral test key, reinstall may be needed for later builds",
    })
    with Path(a.output).open("x", encoding="utf-8") as out:
        json.dump(evidence, out, indent=2)
        out.write("\n")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, ET.ParseError, zipfile.BadZipFile, OSError) as exc:
        # Never include input, archive path, or key text in stdout.
        print("APK verification failed; code=" + diagnostic_code(exc), file=sys.stderr)
        sys.exit(1)
