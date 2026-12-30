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
import xml.etree.ElementTree as ET
import zipfile

NS = "{http://schemas.android.com/apk/res/android}"
PROJECT_URL = b"https://zoaxysnhxpksiwcyrpco.supabase.co"
PACKAGE = "com.hackathon2027.app"
FONTS = ("Manrope_400Regular.ttf", "Manrope_700Bold.ttf")
ALLOWED_ABIS = {"arm64-v8a", "armeabi-v7a", "x86_64", "x86"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def verify_manifest(data):
    m = ET.fromstring(data)
    require(m.tag == "manifest" and m.get("package") == PACKAGE, "Unexpected application id")
    app = m.find("application")
    require(app is not None, "Application missing")
    require(app.get(NS + "usesCleartextTraffic", "false").lower() == "false", "Cleartext enabled")
    require(app.get(NS + "debuggable", "false").lower() == "false", "APK debuggable")
    # Do not accept any custom network config without human review; no local smoke exception.
    require(app.get(NS + "networkSecurityConfig") is None, "Unexpected network security config")
    require(m.get(NS + "testOnly", "false").lower() == "false" and app.get(NS + "testOnly", "false").lower() == "false", "APK testOnly")
    uses_sdk = m.find("uses-sdk")
    require(uses_sdk is not None and (uses_sdk.get(NS + "minSdkVersion") or "").isdigit(), "Minimum SDK unknown")
    return {"package": PACKAGE, "minSdk": int(uses_sdk.get(NS + "minSdkVersion")), "versionName": m.get(NS + "versionName"), "versionCode": m.get(NS + "versionCode")}


def verify_zip(z, font_source, abis, public_key):
    names = z.namelist()
    require(len(names) == len(set(names)), "Duplicate zip entries")
    require(not any("crescedia_smoke_network" in name for name in names), "Emulator smoke config present")
    require(set(abis) and set(abis) <= ALLOWED_ABIS and len(abis) == len(set(abis)), "Invalid ABI set")
    actual = {n.split("/")[1] for n in names if n.startswith("lib/") and n.endswith(".so") and len(n.split("/")) == 3}
    require(actual == set(abis), "Unexpected native ABI set")
    for abi in abis:
        require(any(n.startswith(f"lib/{abi}/") and n.endswith(".so") and "reactnative" in n for n in names), "React Native library missing")
    require("assets/index.android.bundle" in names, "Embedded JS bundle missing")
    bundle = z.read("assets/index.android.bundle")
    require(PROJECT_URL in bundle and public_key in bundle, "Expected demo configuration not embedded")
    # Local HTTP endpoint literals may be present in shared validator code; the approved
    # exact injected project URL/key and signed manifest, not absence of generic literals,
    # are the positive build evidence.
    require(b"@xml/crescedia_smoke_network" not in bundle, "Local smoke network marker present")
    hashes = {}
    for font in FONTS:
        packaged = z.read("assets/fonts/" + font)
        require(packaged == font_source(font), "B00 font bytes differ")
        hashes[font] = hashlib.sha256(packaged).hexdigest()
    return {"abis": sorted(actual), "embeddedBundleSha256": hashlib.sha256(bundle).hexdigest(), "fontSha256": hashes}


def verify_signature(s, *, checked_by_apksigner):
    require(checked_by_apksigner, "Offline caller must first invoke apksigner verify and require success")
    lines = re.findall(r"^Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9]{64})\s*$", s, re.M)
    require(len(lines) == 1 and "CN=CresceDia Academic Demo" in s, "Unexpected or multiple signing certificates")
    require(re.search(r"Verified using v[23] scheme.*:\s*true", s) is not None, "Modern APK signature absent")
    return lines[0].lower()


def self_test():
    manifest = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.hackathon2027.app" android:versionName="0.0.0" android:versionCode="1"><uses-sdk android:minSdkVersion="24"/><application android:usesCleartextTraffic="false"/></manifest>'
    require(verify_manifest(manifest)["minSdk"] == 24, "Manifest positive")
    signature = "Verified using v2 scheme (APK Signature Scheme v2): true\nSigner #1 certificate DN: CN=CresceDia Academic Demo\nSigner #1 certificate SHA-256 digest: " + "a" * 64
    require(verify_signature(signature, checked_by_apksigner=True) == "a" * 64, "Signature format positive")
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
    def check_zip(overrides=None, remove=()):
        with make_zip(overrides, remove) as z:
            verify_zip(z, fonts.__getitem__, ["arm64-v8a"], key)
    negatives = [
        lambda: verify_manifest(manifest.replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"')),
        lambda: verify_manifest(manifest.replace('<application ', '<application android:networkSecurityConfig="@xml/custom" ')),
        lambda: verify_manifest(manifest.replace(PACKAGE, "com.other")),
        lambda: verify_manifest(manifest.replace('<application ', '<application android:debuggable="true" ')),
        lambda: verify_signature(signature, checked_by_apksigner=False),
        lambda: verify_signature(signature.replace("CN=CresceDia Academic Demo", "CN=Android Debug"), checked_by_apksigner=True),
        lambda: check_zip({"lib/x86_64/libreactnative.so": b"x"}),
        lambda: check_zip({"assets/index.android.bundle": b"http://10.0.2.2:54321 " + key}),
        lambda: check_zip({"res/xml/crescedia_smoke_network.xml": b"x"}),
        lambda: check_zip({"assets/fonts/" + FONTS[0]: b"wrong"}),
        lambda: check_zip(remove=("assets/index.android.bundle",)),
    ]
    for f in negatives:
        try:
            f()
        except (ValueError, KeyError):
            continue
        raise AssertionError("Negative fixture accepted")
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
    require(all(getattr(a, n) for n in ("apk", "manifest", "signature", "root", "sha", "abis", "output")), "Missing build evidence parameters")
    require(re.fullmatch(r"[a-f0-9]{40}", a.sha) is not None, "Expected full SHA")
    public_key = os.environ.get("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "")
    require(re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", public_key) is not None, "Expected public project key")
    apk = Path(a.apk)
    fonts = Path(a.root, "packages/ui/assets/fonts")
    evidence = verify_manifest(Path(a.manifest).read_text(encoding="utf-8"))
    with zipfile.ZipFile(apk) as z:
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
        print("APK verification failed; inspect diagnostics privately.", file=sys.stderr)
        sys.exit(1)
