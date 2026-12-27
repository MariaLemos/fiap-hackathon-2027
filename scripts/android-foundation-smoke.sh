#!/usr/bin/env bash
set -euo pipefail

# The runner can report sys.boot_completed while Android services and the ADB
# transport are still reconnecting. Require sustained readiness, not just boot.
wait_for_android() {
  local ready=0
  for ((attempt=1; attempt<=60; attempt++)); do
    if [[ "$(timeout 5 adb get-state 2>/dev/null || true)" == "device" ]] &&
       [[ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == "1" ]] &&
       timeout 5 adb shell cmd package path android >/dev/null 2>&1; then
      ready=$((ready + 1))
      if ((ready >= 6)); then
        echo "Android transport and package manager stable."
        return 0
      fi
    else
      ready=0
    fi
    sleep 3
  done
  adb devices -l
  echo "Android did not reach sustained readiness." >&2
  return 1
}

app_id=com.hackathon2027.app
apk=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
results="${RUNNER_TEMP:?RUNNER_TEMP is required}/maestro-results"
mkdir -p "$results"
wait_for_android
adb install "$apk"

# Clear the real app explicitly before Maestro attaches its driver. The prior
# cold-boot run lost ADB transport immediately during launchApp: clearState.
# Preserve a fresh app, then require readiness again; do not retry test asserts.
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
printf '%s\n' "$clear_result"
[[ "$clear_result" == "Success" ]]
wait_for_android
adb shell pm path "$app_id"
maestro --version
export MAESTRO_CLI_NO_ANALYTICS=1
maestro test --format junit --output "$results/report.xml" --test-output-dir "$results" --debug-output "$results" .maestro/foundation.yaml
