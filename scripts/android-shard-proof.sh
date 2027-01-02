#!/usr/bin/env bash
set -euo pipefail

# Never stream Maestro output to public Actions logs: CLI errors/debug output
# can interpolate fixture passwords, pairing codes and invitation tokens.
# Keep raw output only in the ephemeral runner for the evidence sanitizer.
set +x
umask 077
# Probe only fixed health categories after a failing flow, before the caller
# tears down the emulator. Never print ADB output or retry a stateful action.
android_probe_command() {
  timeout 5 adb "$@"
}
android_failure_probe() {
  local raw rc=0 adb_state=unavailable boot=unavailable pm=unavailable app=unavailable
  raw="$(android_probe_command get-state 2>&1)" || rc=$?
  raw="$(printf '%s' "$raw" | tr -d '\r')"
  if ((rc == 0)) && [[ "$raw" == "device" ]]; then
    adb_state=device
  elif [[ "$raw" == "offline" || "$raw" == *"device offline"* ]]; then
    adb_state=offline
  elif [[ "$raw" == "unauthorized" || "$raw" == *"device unauthorized"* ]]; then
    adb_state=unauthorized
  fi
  if [[ "$adb_state" == device ]]; then
    rc=0
    raw="$(android_probe_command shell getprop sys.boot_completed 2>&1)" || rc=$?
    raw="$(printf '%s' "$raw" | tr -d '\r')"
    if ((rc == 0)); then
      if [[ "$raw" == "1" ]]; then boot=yes
      elif [[ -z "$raw" || "$raw" == "0" ]]; then boot=no; fi
    fi
    rc=0
    raw="$(android_probe_command shell cmd package path android 2>&1)" || rc=$?
    if ((rc == 0)) && [[ "$raw" == package:* ]]; then pm=reachable; fi
    rc=0
    raw="$(android_probe_command shell pidof com.hackathon2027.app 2>&1)" || rc=$?
    raw="$(printf '%s' "$raw" | tr -d '\r')"
    if ((rc == 0)) && [[ "$raw" =~ ^[0-9]+([[:space:]]+[0-9]+)*$ ]]; then
      app=present
    elif ((rc == 1)) && [[ -z "$raw" ]]; then
      app=absent
    fi
  fi
  printf 'Android failure health: adb=%s boot=%s package_manager=%s app_pid=%s\n' "$adb_state" "$boot" "$pm" "$app" >&2
}

run_maestro_private() {
  local log_dir="$1"
  shift
  local flow="${!#}" rc=0
  case "$flow" in
    .maestro/foundation.yaml|.maestro/b04-revoked.yaml|.maestro/b06-task-definition.yaml|.maestro/b05-issue.yaml|.maestro/b05-accept.yaml|.maestro/b07-routine.yaml|.maestro/b08-guided.yaml|.maestro/b09-choices.yaml|.maestro/b10-completion.yaml|.maestro/b11-rewards.yaml) ;;
    *) echo "Unexpected Maestro flow; refused." >&2; return 2 ;;
  esac
  mkdir -p "$log_dir"
  "$@" >"$log_dir/maestro-console.log" 2>&1 || rc=$?
  if ((rc == 0)); then
    printf 'Maestro flow %s: PASSED (exit 0).\n' "$flow"
  else
    printf 'Maestro flow %s: FAILED (exit %d); sanitized diagnostics follow.\n' "$flow" "$rc" >&2
    android_failure_probe || true
  fi
  return "$rc"
}

# Date labels match the shared routine formatter; no runner-clock assumptions.
b10_calendar_labels() {
  python3 -c 'import json,sys; from datetime import date,timedelta
r=json.load(sys.stdin); assert r["ok"] is True
day=date.fromisoformat(r["scheduledDate"]); start=date.fromisoformat(r["scheduledWeekStart"])
assert day.isoformat()==r["scheduledDate"] and start.isoformat()==r["scheduledWeekStart"] and start==day-timedelta(days=day.weekday())
end=start+timedelta(days=6)
months=("jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez")
def short(d): return str(d.day)+" "+months[d.month-1]
year=str(start.year) if start.year==end.year else str(start.year)+" – "+str(end.year)
print(short(day)+" "+str(day.year)+"|"+short(start)+" – "+short(end)+"|"+year)'
}

# Emit only fixed failure categories, regardless of the helper's output or exit status.
calendar_diagnostic() {
  printf '%s' "$1" | python3 -c 'import json,sys
try:
    r=json.load(sys.stdin)
    code=r.get("error") if isinstance(r,dict) and r.get("ok") is False else None
except (ValueError,TypeError):
    code=None
allowed=("fixture_calendar_invalid","fixture_calendar_unsafe","fixture_calendar_mismatch","fixture_calendar_expired")
print(code if isinstance(code,str) and code in allowed else "fixture_calendar_check_failed",file=sys.stderr)'
}
calendar_result_ok() {
  printf '%s' "$1" | python3 -c 'import json,sys
from datetime import date,timedelta
r=json.load(sys.stdin)
assert isinstance(r,dict) and r.get("ok") is True and "error" not in r
c=r["calendar"]
assert isinstance(c,dict) and set(c)=={"timezone","localDate","weekStart"}
assert c["timezone"] in ("America/Sao_Paulo","Asia/Tokyo")
day=date.fromisoformat(c["localDate"])
assert day.isoformat()==c["localDate"] and (day-timedelta(days=day.weekday())).isoformat()==c["weekStart"]' 2>/dev/null
}
calendar_prepare() {
  local result rc=0
  result="$(fixture_email="$1" stable_calendar=1 fixture_request prepare 2>/dev/null)" || rc=$?
  if ((rc != 0)) || ! calendar_result_ok "$result"; then
    calendar_diagnostic "$result"
    return 1
  fi
  printf '%s' "$result"
}
calendar_check_request() {
  printf '%s' "$2" | python3 -c 'import json,sys
r=json.load(sys.stdin); assert r["ok"] is True
print(json.dumps(dict(action="calendar-check",email=sys.argv[1],password=sys.argv[2],childName=sys.argv[3],calendar=r["calendar"])))' "$1" "$fixture_password" "$fixture_child" | python3 supabase/b04-ui-fixtures.py
}
calendar_check() {
  local result rc=0
  if ! calendar_result_ok "$2"; then
    calendar_diagnostic "$2"
    return 1
  fi
  result="$(calendar_check_request "$1" "$2" 2>/dev/null)" || rc=$?
  if ((rc != 0)) || ! calendar_result_ok "$result"; then
    calendar_diagnostic "$result"
    return 1
  fi
  # Compare the exact manifest; do not accept a different, otherwise valid date.
  if ! python3 -c 'import json,sys
assert json.loads(sys.argv[1])["calendar"]==json.loads(sys.argv[2])["calendar"]' "$2" "$result" 2>/dev/null; then
    echo "fixture_calendar_mismatch" >&2
    return 1
  fi
}

# Deterministic guard tests exercise the same wrapper without emulator/credentials.
if [[ "${1:-}" == "--self-test" ]]; then
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  # Synthetic health probes verify only categorical output, never raw ADB data.
  android_probe_command() {
    case "$1" in
      get-state)
        case "$TEST_HEALTH" in
          offline) echo "adb: device offline" >&2; return 1 ;;
          unavailable) echo "synthetic-secret-transport" >&2; return 124 ;;
          unauthorized) echo "adb: device unauthorized" >&2; return 1 ;;
          *) echo device ;;
        esac ;;
      shell)
        case "$2" in
          getprop)
            case "$TEST_HEALTH" in
              recovering) echo 0 ;;
              *) echo 1 ;;
            esac ;;
          cmd)
            if [[ "$TEST_HEALTH" == recovering ]]; then
              echo "synthetic-secret-package" >&2; return 1
            fi
            echo "package:/synthetic-secret-path" ;;
          pidof)
            case "$TEST_HEALTH" in
              healthy) echo "123 456" ;;
              recovering) echo "synthetic-secret-process" >&2; return 124 ;;
              *) return 1 ;;
            esac ;;
          *) return 2 ;;
        esac ;;
      *) return 2 ;;
    esac
  }
  for health_case in offline unavailable unauthorized healthy absent recovering; do
    TEST_HEALTH="$health_case"
    summary="$(android_failure_probe 2>&1)"
    case "$health_case" in
      offline|unavailable|unauthorized)
        expected_health="adb=$health_case boot=unavailable package_manager=unavailable app_pid=unavailable" ;;
      healthy)
        expected_health="adb=device boot=yes package_manager=reachable app_pid=present" ;;
      absent)
        expected_health="adb=device boot=yes package_manager=reachable app_pid=absent" ;;
      recovering)
        expected_health="adb=device boot=no package_manager=unavailable app_pid=unavailable" ;;
    esac
    [[ "$summary" == "Android failure health: $expected_health" ]]
    [[ "$summary" != *"synthetic-secret"* ]]
  done
  TEST_HEALTH=healthy
  maestro() {
    printf '%s\n' 'synthetic-secret-stdout-01234567'
    printf '%s\n' 'synthetic-secret-stderr-01234567' >&2
    return "${TEST_EXIT:-0}"
  }
  for selftest_flow in .maestro/foundation.yaml .maestro/b07-routine.yaml .maestro/b08-guided.yaml .maestro/b09-choices.yaml .maestro/b10-completion.yaml .maestro/b11-rewards.yaml; do
    for expected in 0 37; do
      TEST_EXIT="$expected"
      actual=0
      selftest_dir="$tmp/${selftest_flow##*/}-$expected"
      summary="$(run_maestro_private "$selftest_dir" maestro test "$selftest_flow" 2>&1)" || actual=$?
      [[ "$actual" == "$expected" ]]
      [[ "$summary" == *"exit $expected"* ]]
      [[ "$summary" != *"synthetic-secret"* ]]
      if ((expected == 0)); then
        [[ "$summary" != *"Android failure health:"* ]]
      else
        [[ "$summary" == *"Android failure health: adb=device boot=yes package_manager=reachable app_pid=present"* ]]
      fi
      grep -q 'synthetic-secret-stdout-' "$selftest_dir/maestro-console.log"
      grep -q 'synthetic-secret-stderr-' "$selftest_dir/maestro-console.log"
    done
  done
  # Reject unknown flows and path aliases before running the CLI or creating logs.
  for rejected_flow in .maestro/unknown.yaml .maestro/../.maestro/b10-completion.yaml; do
    actual=0
    selftest_dir="$tmp/rejected"
    summary="$(run_maestro_private "$selftest_dir" maestro test "$rejected_flow" 2>&1)" || actual=$?
    [[ "$actual" == "2" ]]
    [[ "$summary" == "Unexpected Maestro flow; refused." ]]
    [[ ! -e "$selftest_dir" ]]
  done
  # Cross-year Thursday, Sunday→Monday boundary, and mismatched fixture week.
  [[ "$(printf '%s' '{"ok":true,"scheduledDate":"2026-12-31","scheduledWeekStart":"2026-12-28"}' | b10_calendar_labels)" == '31 dez 2026|28 dez – 3 jan|2026 – 2027' ]]
  [[ "$(printf '%s' '{"ok":true,"scheduledDate":"2027-01-03","scheduledWeekStart":"2026-12-28"}' | b10_calendar_labels)" == '3 jan 2027|28 dez – 3 jan|2026 – 2027' ]]
  [[ "$(printf '%s' '{"ok":true,"scheduledDate":"2027-01-04","scheduledWeekStart":"2027-01-04"}' | b10_calendar_labels)" == '4 jan 2027|4 jan – 10 jan|2027' ]]
  if printf '%s' '{"ok":true,"scheduledDate":"2027-01-03","scheduledWeekStart":"2027-01-04"}' | b10_calendar_labels >/dev/null 2>&1; then
    echo "Invalid B10 fixture week accepted." >&2; exit 1
  fi
  # Exercise the actual stderr-safe wrappers; never call a real fixture helper.
  fixture_request() {
    printf '%s' "$TEST_CALENDAR_RESPONSE"
    echo synthetic-secret-fixture-stderr >&2
    return "$TEST_CALENDAR_EXIT"
  }
  calendar_check_request() {
    fixture_request
  }
  calendar_ok='{"ok":true,"calendar":{"timezone":"America/Sao_Paulo","localDate":"2027-01-04","weekStart":"2027-01-04"}}'
  TEST_CALENDAR_RESPONSE="$calendar_ok"
  TEST_CALENDAR_EXIT=0
  [[ "$(calendar_prepare synthetic@example.com 2>&1)" == "$calendar_ok" ]]
  [[ -z "$(calendar_check synthetic@example.com "$calendar_ok" 2>&1)" ]]
  for exit_code in 0 1; do
    TEST_CALENDAR_EXIT="$exit_code"
    for category in fixture_calendar_invalid fixture_calendar_unsafe fixture_calendar_mismatch fixture_calendar_expired; do
      TEST_CALENDAR_RESPONSE="{\"ok\":false,\"error\":\"$category\"}"
      for mode in prepare check; do
        actual=0
        if [[ "$mode" == prepare ]]; then
          summary="$(calendar_prepare synthetic@example.com 2>&1)" || actual=$?
        else
          summary="$(calendar_check synthetic@example.com "$calendar_ok" 2>&1)" || actual=$?
        fi
        [[ "$actual" == 1 && "$summary" == "$category" ]]
      done
    done
    for invalid in 'synthetic-secret-malformed' 'null' '[]' '42' 'true' '{"ok":false,"error":[]}' '{"ok":false,"error":{}}' '{"ok":false,"error":"synthetic-secret-unknown"}' '{"ok":false,"error":true}' '{"ok":true}' '{"ok":"true","calendar":{}}' '{"ok":true,"calendar":{"timezone":"synthetic-secret","localDate":"2027-01-04","weekStart":"2027-01-04"}}'; do
      TEST_CALENDAR_RESPONSE="$invalid"
      actual=0
      summary="$(calendar_prepare synthetic@example.com 2>&1)" || actual=$?
      [[ "$actual" == 1 && "$summary" == fixture_calendar_check_failed ]]
      actual=0
      summary="$(calendar_check synthetic@example.com "$calendar_ok" 2>&1)" || actual=$?
      [[ "$actual" == 1 && "$summary" == fixture_calendar_check_failed ]]
    done
  done
  TEST_CALENDAR_RESPONSE="$calendar_ok"
  TEST_CALENDAR_EXIT=1
  actual=0
  summary="$(calendar_prepare synthetic@example.com 2>&1)" || actual=$?
  [[ "$actual" == 1 && "$summary" == fixture_calendar_check_failed ]]
  actual=0
  summary="$(calendar_check synthetic@example.com "$calendar_ok" 2>&1)" || actual=$?
  [[ "$actual" == 1 && "$summary" == fixture_calendar_check_failed ]]
  TEST_CALENDAR_EXIT=0
  TEST_CALENDAR_RESPONSE='{"ok":true,"calendar":{"timezone":"Asia/Tokyo","localDate":"2027-01-04","weekStart":"2027-01-04"}}'
  actual=0
  summary="$(calendar_check synthetic@example.com "$calendar_ok" 2>&1)" || actual=$?
  [[ "$actual" == 1 && "$summary" == fixture_calendar_mismatch ]]
  actual=0
  summary="$(calendar_check synthetic@example.com synthetic-secret-invalid 2>&1)" || actual=$?
  [[ "$actual" == 1 && "$summary" == fixture_calendar_check_failed ]]
  PYTHONDONTWRITEBYTECODE=1 python3 "$(dirname "${BASH_SOURCE[0]}")/../supabase/test-fixture-calendar.py"
  echo "Calendar fixture private-console and fail-closed self-tests passed."
  echo "B10 exact scheduled-day/week label self-tests passed."
  echo "Maestro private-console success/failure self-tests passed."
  echo "Maestro private-console refusal self-tests passed."
  exit 0
fi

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

proof_group="${CRESCEDIA_ANDROID_PROOF_GROUP:?Explicit proof group required}"
case "$proof_group" in A|B|C) ;; *) echo "Unknown Android proof group." >&2; exit 2;; esac
app_id=com.hackathon2027.app
apk=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
results="${RUNNER_TEMP:?RUNNER_TEMP is required}/maestro-results"
mkdir -p "$results"
wait_for_android
adb install "$apk"

if [[ "$proof_group" == A ]]; then
# Clear the real app explicitly before Maestro attaches its driver. The prior
# cold-boot run lost ADB transport immediately during launchApp: clearState.
# Preserve a fresh app, then require readiness again; do not retry test asserts.
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
printf '%s\n' "$clear_result"
[[ "$clear_result" == "Success" ]]
wait_for_android
fi
adb shell pm path "$app_id"
maestro --version
export MAESTRO_CLI_NO_ANALYTICS=1
# Generate synthetic accounts through the real local Auth/Mailpit/RPC helper.
# No privileged token, production endpoint or user data enters the app.
fixture_email="b04-ui-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
fixture_password='FixtureOnly-2027!'
fixture_child='Criança Android A'
fixture_request() {
  python3 -c 'import json,sys
action,email,password,child=sys.argv[1:5]
stable=sys.argv[5]
payload=dict(action=action,email=email,password=password)
if action=="prepare":
    payload.update(familyName="Família Android",guardianName="Responsável Android",children=[child,"Criança Android B"])
    if stable=="1": payload["stableCalendar"]=True
else:
    payload["childName"]=child
    if action=="revoke": payload["deviceLabel"]="Android"
print(json.dumps(payload))' "$1" "$fixture_email" "$fixture_password" "$fixture_child" "${stable_calendar:-0}" | python3 supabase/b04-ui-fixtures.py
}
if [[ "$proof_group" == A ]]; then
fixture_prepare="$(fixture_request prepare)"
printf '%s' "$fixture_prepare" | python3 -c 'import json,sys; assert json.load(sys.stdin)["ok"] is True'
fixture_code="$(fixture_request issue | python3 -c 'import json,sys; result=json.load(sys.stdin); assert result["ok"] is True; print(result["code"])')"
run_maestro_private "$results" maestro test --format junit --output "$results/report.xml" --test-output-dir "$results" --debug-output "$results" \
  -e "B04_EMAIL=$fixture_email" -e "B04_PASSWORD=$fixture_password" -e "B04_CODE=$fixture_code" .maestro/foundation.yaml
# Independent guardian revokes the still-running child's session. Do not clear app or repeat asserts.
fixture_revoked="$(fixture_request revoke)"
printf '%s' "$fixture_revoked" | python3 -c 'import json,sys; assert json.load(sys.stdin)["ok"] is True'
repair_code="$(fixture_request issue | python3 -c 'import json,sys; result=json.load(sys.stdin); assert result["ok"] is True; print(result["code"])')"
mkdir -p "$results/revoked"
run_maestro_private "$results/revoked" maestro test --format junit --output "$results/revoked/report.xml" --test-output-dir "$results/revoked" --debug-output "$results/revoked" \
  -e "B04_REPAIR_CODE=$repair_code" .maestro/b04-revoked.yaml

# Extend the same real local fixture on the running app; no new build or app clear.
mkdir -p "$results/b06"
run_maestro_private "$results/b06" maestro test --format junit --output "$results/b06/report.xml" --test-output-dir "$results/b06" --debug-output "$results/b06" \
  -e "B04_EMAIL=$fixture_email" -e "B04_PASSWORD=$fixture_password" .maestro/b06-task-definition.yaml
python3 -c 'import json,sys; print(json.dumps({"email":sys.argv[1],"password":sys.argv[2]}))' "$fixture_email" "$fixture_password" | python3 supabase/check-b06-ui-fixture.py

# Separate B05 journey after preserving B04 and B06 assertions.
b05_email="b04-ui-b05-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
python3 -c 'import json,sys;print(json.dumps(dict(action="register",email=sys.argv[1],password=sys.argv[2])))' "$b05_email" "$fixture_password" | python3 supabase/b05-ui-fixtures.py | python3 -c 'import json,sys;assert json.load(sys.stdin)["ok"] is True'
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
[[ "$clear_result" == "Success" ]]
wait_for_android
mkdir -p "$results/b05-issue" "$results/b05-accept"
run_maestro_private "$results/b05-issue" maestro test --format junit --output "$results/b05-issue/report.xml" --test-output-dir "$results/b05-issue" --debug-output "$results/b05-issue" \
  -e "B04_EMAIL=$fixture_email" -e "B04_PASSWORD=$fixture_password" -e "B05_EMAIL=$b05_email" .maestro/b05-issue.yaml
b05_token="$(python3 -c 'import json,sys;print(json.dumps(dict(action="capture",email=sys.argv[1])))' "$b05_email" | python3 supabase/b05-ui-fixtures.py | python3 -c 'import json,sys;r=json.load(sys.stdin);assert r["ok"] is True;print(r["token"])')"
run_maestro_private "$results/b05-accept" maestro test --format junit --output "$results/b05-accept/report.xml" --test-output-dir "$results/b05-accept" --debug-output "$results/b05-accept" \
  -e "B05_EMAIL=$b05_email" -e "B04_PASSWORD=$fixture_password" -e "B05_TOKEN=$b05_token" .maestro/b05-accept.yaml

fi
if [[ "$proof_group" == B ]]; then
# B07 is a separate real family, preserving B06's already-verified archived
# task and the original B05 membership. Prepare through existing Auth/Mailpit
# fixture and seed occurrences through the guardian-authorized task RPC only.
b07_email="b04-ui-b07-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
b07_prepare="$(fixture_email="$b07_email" fixture_request prepare)"
printf '%s' "$b07_prepare" | python3 -c 'import json,sys; result=json.load(sys.stdin); assert result["ok"] is True'
python3 -c 'import json,sys; print(json.dumps(dict(email=sys.argv[1],password=sys.argv[2],childA=sys.argv[3],childB="Criança Android B",twoDayWindow=True)))' "$b07_email" "$fixture_password" "$fixture_child" \
  | python3 supabase/b07-ui-fixtures.py \
  | python3 -c 'import json,sys; result=json.load(sys.stdin)
if result=={"ok":False,"error":"local_fixture_date_rollover"}:
    print("B07 fixture setup crossed local midnight; no journey executed.",file=sys.stderr)
    sys.exit(1)
assert result=={"ok":True}'
b07_code="$(fixture_email="$b07_email" fixture_request issue | python3 -c 'import json,sys; result=json.load(sys.stdin); assert result["ok"] is True; print(result["code"])')"
# This is an independent identity, not a retry or reset within the B04/B06
# or B05 assertions. Reset before the driver attaches and check real readiness.
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
[[ "$clear_result" == "Success" ]]
mkdir -p "$results/b07"
wait_for_android
run_maestro_private "$results/b07" maestro test --format junit --output "$results/b07/report.xml" --test-output-dir "$results/b07" --debug-output "$results/b07" \
  -e "B04_EMAIL=$b07_email" -e "B04_PASSWORD=$fixture_password" -e "B07_CODE=$b07_code" .maestro/b07-routine.yaml


# B08 has a separate local family and distinct real occurrences for siblings.
# Keep only verified fixture IDs in shell variables; never log input or output.
b08_email="b04-ui-b08-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
b08_prepare="$(calendar_prepare "$b08_email")"
calendar_check "$b08_email" "$b08_prepare"
b08_fixture="$(python3 -c 'import json,sys; print(json.dumps(dict(email=sys.argv[1],password=sys.argv[2],childA=sys.argv[3],childB="Criança Android B")))' "$b08_email" "$fixture_password" "$fixture_child" | python3 supabase/b08-ui-fixtures.py)"
b08_occurrence_id="$(printf '%s' "$b08_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["occurrenceId"]))')"
b08_other_occurrence_id="$(printf '%s' "$b08_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["otherOccurrenceId"]))')"
[[ "$b08_occurrence_id" != "$b08_other_occurrence_id" ]]
calendar_check "$b08_email" "$b08_prepare"
b08_code="$(fixture_email="$b08_email" fixture_request issue | python3 -c 'import json,sys; r=json.load(sys.stdin); assert r["ok"] is True; print(r["code"])')"
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
[[ "$clear_result" == "Success" ]]
mkdir -p "$results/b08"
wait_for_android
run_maestro_private "$results/b08" maestro test --format junit --output "$results/b08/report.xml" --test-output-dir "$results/b08" --debug-output "$results/b08" \
  -e "B08_CODE=$b08_code" -e "B08_OCCURRENCE_ID=$b08_occurrence_id" -e "B08_OTHER_OCCURRENCE_ID=$b08_other_occurrence_id" .maestro/b08-guided.yaml
calendar_check "$b08_email" "$b08_prepare"

# B09 uses a separate synthetic family. Create actual templates/groups via
# guardian-authorized local RPCs; do not reuse B08's child identity.
b09_email="b04-ui-b09-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
b09_prepare="$(calendar_prepare "$b09_email")"
calendar_check "$b09_email" "$b09_prepare"
python3 -c 'import json,sys; print(json.dumps(dict(email=sys.argv[1],password=sys.argv[2],childA=sys.argv[3],childB="Criança Android B")))' "$b09_email" "$fixture_password" "$fixture_child" \
  | python3 supabase/b09-ui-fixtures.py \
  | python3 -c 'import json,sys; assert json.load(sys.stdin)=={"ok":True}'
calendar_check "$b09_email" "$b09_prepare"
b09_code="$(fixture_email="$b09_email" fixture_request issue | python3 -c 'import json,sys; r=json.load(sys.stdin); assert r["ok"] is True; print(r["code"])')"
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
[[ "$clear_result" == "Success" ]]
mkdir -p "$results/b09"
wait_for_android
run_maestro_private "$results/b09" maestro test --format junit --output "$results/b09/report.xml" --test-output-dir "$results/b09" --debug-output "$results/b09" \
  -e "B09_CODE=$b09_code" .maestro/b09-choices.yaml
calendar_check "$b09_email" "$b09_prepare"


fi
if [[ "$proof_group" == C ]]; then
# B10 uses an independent local fixture with three distinct completion modes.
b10_email="b04-ui-b10-android-$(date +%s)-${GITHUB_RUN_ATTEMPT:-1}@example.com"
b10_prepare="$(calendar_prepare "$b10_email")"
calendar_check "$b10_email" "$b10_prepare"
b10_fixture="$(python3 -c 'import json,sys; print(json.dumps(dict(email=sys.argv[1],password=sys.argv[2],childA=sys.argv[3],childB="Criança Android B")))' "$b10_email" "$fixture_password" "$fixture_child" | python3 supabase/b10-ui-fixtures.py)"
b10_self_id="$(printf '%s' "$b10_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["selfId"]))')"
b10_guardian_id="$(printf '%s' "$b10_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["guardianId"]))')"
b10_batch_id="$(printf '%s' "$b10_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["batchId"]))')"
b10_batch_zero_id="$(printf '%s' "$b10_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["batchZeroId"]))')"
b10_other_id="$(printf '%s' "$b10_fixture" | python3 -c 'import json,sys,uuid; r=json.load(sys.stdin); assert r["ok"] is True; print(uuid.UUID(r["otherId"]))')"
# The guardian can open the weekly view after the family midnight or after
# Monday starts. Use the exact once-task date returned by the local fixture,
# rather than the runner clock or the implicit current-day viewport.
b10_calendar="$(printf '%s' "$b10_fixture" | b10_calendar_labels)"
IFS='|' read -r b10_day_label b10_week_label b10_week_year <<< "$b10_calendar"
[[ -n "$b10_day_label" && -n "$b10_week_label" && -n "$b10_week_year" ]]
calendar_check "$b10_email" "$b10_prepare"
b10_code="$(fixture_email="$b10_email" fixture_request issue | python3 -c 'import json,sys; r=json.load(sys.stdin); assert r["ok"] is True; print(r["code"])')"
clear_result="$(timeout 30 adb shell pm clear "$app_id" | tr -d '\r')"
[[ "$clear_result" == "Success" ]]
mkdir -p "$results/b10"
wait_for_android
run_maestro_private "$results/b10" maestro test --format junit --output "$results/b10/report.xml" --test-output-dir "$results/b10" --debug-output "$results/b10" \
  -e "B04_EMAIL=$b10_email" -e "B04_PASSWORD=$fixture_password" -e "B10_CODE=$b10_code" -e "B10_SELF_ID=$b10_self_id" -e "B10_GUARDIAN_ID=$b10_guardian_id" -e "B10_OTHER_ID=$b10_other_id" -e "B10_BATCH_ID=$b10_batch_id" -e "B10_BATCH_ZERO_ID=$b10_batch_zero_id" -e "B10_DAY_LABEL=$b10_day_label" -e "B10_WEEK_LABEL=$b10_week_label" -e "B10_WEEK_YEAR=$b10_week_year" .maestro/b10-completion.yaml
calendar_check "$b10_email" "$b10_prepare"


# B11 uses the already-proven B10 wallet (A 17, B 0). No reset or additional build.
# Issue one fresh child pairing code immediately before the real rewards journey.
b11_code="$(fixture_email="$b10_email" fixture_request issue | python3 -c 'import json,sys; r=json.load(sys.stdin); assert r["ok"] is True; print(r["code"])')"
mkdir -p "$results/b11"
run_maestro_private "$results/b11" maestro test --format junit --output "$results/b11/report.xml" --test-output-dir "$results/b11" --debug-output "$results/b11" \
  -e "B04_EMAIL=$b10_email" -e "B04_PASSWORD=$fixture_password" -e "B11_CODE=$b11_code" .maestro/b11-rewards.yaml
fi
