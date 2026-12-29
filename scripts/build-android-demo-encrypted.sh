#!/usr/bin/env bash
# Owner-approved encrypted handoff ONLY. No plaintext publication.
set -euo pipefail
umask 077
die(){ printf '%s\n' "$*" >&2; exit 1; }
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REF:-}" == refs/heads/main && "${CRESCEDIA_CIPHERTEXT_APPROVED:-}" == true ]] || die "Not an approved handoff runner."
[[ "${APPROVED_SHA:-}" =~ ^[a-f0-9]{40}$ && "$APPROVED_SHA" == "${GITHUB_SHA:-}" && "$(git rev-parse HEAD)" == "$APPROVED_SHA" ]] || die "Invalid or mismatching SHA."
[[ "${APPROVED_ABI:-}" =~ ^(arm64-v8a|armeabi-v7a|x86_64|x86)$ ]] || die "Invalid ABI."
[[ "${EXPO_PUBLIC_SUPABASE_URL:-}" == https://zoaxysnhxpksiwcyrpco.supabase.co && "${EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" =~ ^sb_publishable_[A-Za-z0-9_-]+$ ]] || die "Invalid demo public configuration."
[[ -z "${SUPABASE_ACCESS_TOKEN:-}${SUPABASE_DB_PASSWORD:-}${SUPABASE_DB_URL:-}${SUPABASE_SERVICE_ROLE_KEY:-}${SUPABASE_SECRET_KEY:-}${VERCEL_TOKEN:-}${BREVO_API_KEY:-}${CRESCEDIA_LOCAL_BACKEND_SMOKE:-}" ]] || die "Unexpected credential or local-smoke mode."
[[ -z "$(git status --porcelain --untracked-files=all)" && ! -e apps/mobile/android ]] || die "Checkout not pristine."
for d in . apps/mobile; do
  for f in .env .env.local .env.production .env.production.local .env.development .env.development.local; do
    [[ ! -e "$d/$f" ]] || die "Unexpected dotenv."
  done
done
[[ "$(node --version)" == v22.24.0 && "$(pnpm --version)" == 10.34.10 && "$(javac -version 2>&1)" =~ ^javac\ 17\. ]] || die "Toolchain mismatch."
root="$(git rev-parse --show-toplevel)"
cd "$root"
work="$(mktemp -d "$RUNNER_TEMP/crescedia-private.XXXXXXXX")"
trap 'rm -rf -- "$work"; unset CRESCEDIA_DEMO_KEY_PASS' EXIT
out="$RUNNER_TEMP/crescedia-encrypted-delivery"
[[ ! -e "$out" ]] || die "Existing handoff directory refused."
# Strict base64 public DER cert, self-signed, nonexpired RSA exactly 3072 bits.
python3 - "$work/recipient.der" <<'PY'
import base64, os, sys
from pathlib import Path
s = os.environ.get("RECIPIENT_CERT_B64", "")
assert 0 < len(s) <= 4096
b = base64.b64decode(s, validate=True)
assert base64.b64encode(b).decode() == s
Path(sys.argv[1]).write_bytes(b)
PY
openssl x509 -inform DER -in "$work/recipient.der" -out "$work/recipient.pem" || die "Invalid certificate."
openssl x509 -in "$work/recipient.pem" -checkend 0 -noout >/dev/null || die "Expired certificate."
openssl verify -CAfile "$work/recipient.pem" "$work/recipient.pem" >/dev/null || die "Invalid self-signed certificate."
openssl x509 -in "$work/recipient.pem" -pubkey -noout | openssl rsa -pubin -text -noout >"$work/pubkey.txt" 2>/dev/null || die "Not RSA."
grep -Eq '^Public-Key: \(3072 bit\)' "$work/pubkey.txt" || die "RSA-3072 required."
unset RECIPIENT_CERT_B64
# Build exactly as local private script, but all step statuses explicitly checked.
log="$work/build.log"
pnpm install --frozen-lockfile --prod=false >"$log" 2>&1 || die "Install failed (private log suppressed)."
pnpm --filter @hackathon/mobile check:expo >>"$log" 2>&1 || die "Expo check failed."
pnpm --filter @hackathon/mobile exec expo prebuild --platform android --no-install >>"$log" 2>&1 || die "Expo prebuild failed."
git diff --exit-code -- pnpm-lock.yaml >>"$log" 2>&1 || die "Lockfile changed."
(cd apps/mobile/android && ./gradlew --no-daemon :app:assembleRelease "-PreactNativeArchitectures=$APPROVED_ABI") >>"$log" 2>&1 || die "Gradle build failed."
raw="$root/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
[[ -f "$raw" ]] || die "APK not generated."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
tool="$sdk/build-tools/37.0.0"
analyzer="$sdk/cmdline-tools/latest/bin/apkanalyzer"
[[ -x "$tool/apksigner" && -x "$tool/zipalign" && -x "$analyzer" ]] || die "APK verification tools missing."
export CRESCEDIA_DEMO_KEY_PASS
CRESCEDIA_DEMO_KEY_PASS="$(python3 -c 'import secrets; print(secrets.token_urlsafe(36))')"
keytool -genkeypair -alias crescedia-demo -keyalg RSA -keysize 2048 -validity 30 -storetype PKCS12 \
  -keystore "$work/demo.p12" -storepass:env CRESCEDIA_DEMO_KEY_PASS -keypass:env CRESCEDIA_DEMO_KEY_PASS \
  -dname 'CN=CresceDia Academic Demo' >"$work/keytool.log" 2>&1 || die "Signing key creation failed."
"$tool/zipalign" -P 16 -f 4 "$raw" "$work/aligned.apk" >"$work/align.log" 2>&1 || die "Alignment failed."
name="CresceDia-demo-${APPROVED_SHA:0:12}.apk"
apk="$work/$name"
"$tool/apksigner" sign --ks "$work/demo.p12" --ks-key-alias crescedia-demo \
  --ks-pass env:CRESCEDIA_DEMO_KEY_PASS --key-pass env:CRESCEDIA_DEMO_KEY_PASS \
  --out "$apk" "$work/aligned.apk" >"$work/sign.log" 2>&1 || die "Signing failed."
"$tool/zipalign" -P 16 -c 4 "$apk" >"$work/check-align.log" 2>&1 || die "APK alignment invalid."
"$tool/apksigner" verify --verbose --print-certs "$apk" >"$work/signature.txt" || die "APK signature invalid."
"$analyzer" manifest print "$apk" >"$work/manifest.xml" || die "Manifest inspection failed."
python3 scripts/verify-android-demo-private.py --apk "$apk" --manifest "$work/manifest.xml" \
  --signature "$work/signature.txt" --root "$root" --sha "$APPROVED_SHA" --abis "$APPROVED_ABI" \
  --output "$work/evidence.json" || die "APK verification failed."
# Only these two validated private files become the encrypted envelope.
tar --format=ustar -C "$work" -cf "$work/private.tar" "$name" evidence.json || die "Private bundle failed."
openssl cms -encrypt -binary -aes-256-gcm -outform DER -recip "$work/recipient.pem" \
  -keyopt rsa_padding_mode:oaep -keyopt rsa_oaep_md:sha256 -keyopt rsa_mgf1_md:sha256 \
  -in "$work/private.tar" -out "$work/delivery.cms" || die "Encryption failed."
[[ -s "$work/delivery.cms" ]] || die "Empty encrypted envelope."
# Ensure expected CMS AuthEnvelopedData / cipher / OAEP algorithms; do not print ciphertext.
openssl cms -cmsout -inform DER -in "$work/delivery.cms" -print >"$work/cms-info" || die "Invalid envelope."
grep -q 'id-smime-ct-authEnvelopedData' "$work/cms-info" || die "Not AuthEnvelopedData."
grep -q 'aes-256-gcm' "$work/cms-info" || die "Not AES-256-GCM."
grep -q 'rsaesOaep' "$work/cms-info" || die "Not RSA OAEP."
python3 - "$work" <<'PY'
import hashlib, json, os, sys
from pathlib import Path
w=Path(sys.argv[1])
def digest(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()
c=w/"delivery.cms"
r={"sha":os.environ["APPROVED_SHA"],"foundationRunId":os.environ["FOUNDATION_RUN_ID"],"abi":os.environ["APPROVED_ABI"],"recipientCertSha256":digest(w/"recipient.der"),"ciphertextSha256":digest(c),"ciphertextBytes":c.stat().st_size,"format":"CMS AuthEnvelopedData AES-256-GCM RSA-3072 OAEP-SHA256/MGF1-SHA256"}
(w/"receipt.json").write_text(json.dumps(r,indent=2)+"\n",encoding="utf-8")
PY
mkdir -m 700 "$out"
mv -- "$work/delivery.cms" "$work/receipt.json" "$out/"
# No raw APK remains in the checkout either. Runner is ephemeral.
rm -f -- "$raw" "$raw.idsig"
printf '%s\n' 'Verified ciphertext and receipt ready. No plaintext artifact or APK published.'
