#!/usr/bin/env bash
# Private-cloud-only B02 APK build. No deploy, provider calls or upload.
set -euo pipefail
umask 077
die(){ printf '%s\n' "$*" >&2; exit 1; }

# Explicit guards matter: Bash suppresses errexit in a subshell/function used
# as the left operand of ||. Never depend on set -e inside this sequence.
build_gradle(){ ./gradlew --no-daemon :app:assembleRelease "-PreactNativeArchitectures=$1"; }
build_steps(){
  pnpm install --frozen-lockfile --prod=false || return 1
  pnpm --filter @hackathon/mobile check:expo || return 1
  pnpm --filter @hackathon/mobile exec expo prebuild --platform android --no-install || return 1
  git diff --exit-code -- pnpm-lock.yaml || return 1
  cd apps/mobile/android || return 1
  build_gradle "$1" || return 1
}

# Mock every step: later steps would succeed if reached. No SDK, checkout,
# provider credentials, filesystem writes or build are needed for this test.
self_test(){
  local failed_step count
  for failed_step in 0 1 2 3 4 5 6; do
    (
      count=0
      mock_step(){ count=$((count + 1)); [[ "$count" != "$failed_step" ]]; }
      pnpm(){ mock_step; }
      git(){ mock_step; }
      cd(){ mock_step; }
      build_gradle(){ mock_step; }
      if build_steps arm64-v8a; then
        [[ "$failed_step" == 0 && "$count" == 6 ]] || exit 1
      else
        [[ "$failed_step" != 0 && "$count" == "$failed_step" ]] || exit 1
      fi
    ) || die "Build fail-closed self-test failed at mock step $failed_step."
  done
  printf '%s\n' 'Build step self-test: one success and six fail-closed negatives passed.'
}
if [[ $# == 1 && "$1" == --self-test ]]; then self_test; exit 0; fi
[[ "${GITHUB_ACTIONS:-}" != true && "${CI:-}" != true && "${CI:-}" != 1 ]] || die "Private build forbidden in public CI."
[[ $# == 4 ]] || die "Usage: bash scripts/build-android-demo-private.sh <approved-full-sha> <abi[,abi]> <build-tools-version> <new-private-output-directory>"
sha="$1"; abis="$2"; bt="$3"; out="$4"
[[ "$sha" =~ ^[a-f0-9]{40}$ ]] || die "Require full SHA."
[[ "$abis" =~ ^(arm64-v8a|armeabi-v7a|x86_64|x86)(,(arm64-v8a|armeabi-v7a|x86_64|x86))*$ ]] || die "Unsupported ABI list."
[[ "$bt" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Require explicit installed Android build-tools version."
root="$(git rev-parse --show-toplevel)"
cd "$root"
[[ "$(git rev-parse HEAD)" == "$sha" ]] || die "Checkout differs from approved SHA."
[[ -z "$(git status --porcelain --untracked-files=all)" ]] || die "Use pristine checkout."
[[ ! -e apps/mobile/android ]] || die "Native tree already exists; use pristine checkout."
[[ "${EXPO_PUBLIC_SUPABASE_URL:-}" == 'https://zoaxysnhxpksiwcyrpco.supabase.co' ]] || die "Unapproved backend URL."
[[ "${EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY:-}" =~ ^sb_publishable_[A-Za-z0-9_-]+$ ]] || die "Require only the public publishable key for this project."
[[ -z "${SUPABASE_ACCESS_TOKEN:-}${SUPABASE_DB_PASSWORD:-}${SUPABASE_DB_URL:-}${SUPABASE_SERVICE_ROLE_KEY:-}${SUPABASE_SECRET_KEY:-}${VERCEL_TOKEN:-}${BREVO_API_KEY:-}" ]] || die "Provider secrets must not be present."
[[ -z "${CRESCEDIA_LOCAL_BACKEND_SMOKE:-}" ]] || die "Local smoke mode forbidden."
# No ignored environment files can override the reviewed configuration.
for d in . apps/mobile; do
  for f in .env .env.local .env.production .env.production.local .env.development .env.development.local; do
    [[ ! -e "$d/$f" ]] || die "Unexpected dotenv file in checkout."
  done
done
[[ "$(node --version)" == v22.24.0 ]] || die "Pin Node 22.24.0."
[[ "$(pnpm --version)" == 10.34.10 ]] || die "Pin pnpm 10.34.10."
[[ "$(javac -version 2>&1)" =~ ^javac\ 17\. ]] || die "Require JDK 17 (not JRE)."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
[[ -d "$sdk" ]] || die "Android SDK missing."
[[ -z "${ANDROID_HOME:-}" || -z "${ANDROID_SDK_ROOT:-}" || "$ANDROID_HOME" == "$ANDROID_SDK_ROOT" ]] || die "SDK paths differ."
tool="$sdk/build-tools/$bt"
[[ -x "$tool/apksigner" && -x "$tool/zipalign" && -x "$tool/aapt2" ]] || die "Installed Android build tools incomplete."
analyzer="$sdk/cmdline-tools/latest/bin/apkanalyzer"
[[ -x "$analyzer" ]] || die "Android apkanalyzer missing."
out="$(realpath -m "$out")"
[[ "$out/" != "$root/"* ]] || die "Keep APK output outside checkout."
[[ ! -e "$out" ]] || die "Output must be a new private directory."
mkdir -m 700 -- "$out"
export EXPO_NO_TELEMETRY=1 CI=1 NODE_ENV=production
# Files remain private; no raw build logs are sent or uploaded.
buildlog="$out/build.private.log"
(build_steps "$abis") >"$buildlog" 2>&1 || die "Build failed; inspect private log locally."
raw="$root/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
[[ -f "$raw" ]] || die "APK not generated."
# Re-sign with a distinct ephemeral test key (no production/private user key).
# The key is destroyed, so subsequent independently signed builds require reinstall.
signwork="$(mktemp -d "$out/sign.XXXXXXXX")"
trap 'rm -rf -- "$signwork"; unset CRESCEDIA_DEMO_KEY_PASS' EXIT
export CRESCEDIA_DEMO_KEY_PASS
CRESCEDIA_DEMO_KEY_PASS="$(python3 -c 'import secrets; print(secrets.token_urlsafe(36))')"
keytool -genkeypair -alias crescedia-demo -keyalg RSA -keysize 2048 -validity 30 -storetype PKCS12 \
  -keystore "$signwork/demo.p12" -storepass:env CRESCEDIA_DEMO_KEY_PASS -keypass:env CRESCEDIA_DEMO_KEY_PASS \
  -dname 'CN=CresceDia Academic Demo' >"$signwork/keytool.log" 2>&1 || die "Test key creation failed."
"$tool/zipalign" -P 16 -f 4 "$raw" "$signwork/aligned.apk" >"$signwork/align.log" 2>&1 || die "APK alignment failed."
apk="$signwork/CresceDia-demo-${sha:0:12}.apk"
"$tool/apksigner" sign --ks "$signwork/demo.p12" --ks-key-alias crescedia-demo \
  --ks-pass env:CRESCEDIA_DEMO_KEY_PASS --key-pass env:CRESCEDIA_DEMO_KEY_PASS \
  --out "$apk" "$signwork/aligned.apk" >"$signwork/sign.log" 2>&1 || die "APK signing failed."
"$tool/zipalign" -P 16 -c 4 "$apk" >"$signwork/check-align.log" 2>&1 || die "Signed APK alignment invalid."
"$tool/apksigner" verify --verbose --print-certs "$apk" >"$signwork/signature.txt" || die "Signature verification failed."
"$analyzer" manifest print "$apk" >"$signwork/manifest.xml" || die "Manifest inspection failed."
python3 "$root/scripts/verify-android-demo-private.py" --apk "$apk" --manifest "$signwork/manifest.xml" \
  --signature "$signwork/signature.txt" --root "$root" --sha "$sha" --abis "$abis" \
  --output "$signwork/evidence.json" || die "APK verification failed: do not transfer."
mv -- "$apk" "$out/"
mv -- "$signwork/evidence.json" "$out/"
printf 'Private APK verified. Transfer only through authorized private Library; no publication.\n'
