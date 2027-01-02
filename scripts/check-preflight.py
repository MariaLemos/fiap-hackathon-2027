"""Fail-fast source checks; PostgreSQL and the actual Android run remain authoritative."""
import argparse
import re
import subprocess
import sys
from pathlib import Path

import yaml
from pglast import parse_sql

ROOT = Path(__file__).resolve().parents[1]


class UniqueLoader(yaml.BaseLoader):
    """BaseLoader preserves GitHub's 'on' key and detects duplicate mappings."""
    def construct_mapping(self, node, deep=False):
        mapping = {}
        for key_node, value_node in node.value:
            key = self.construct_object(key_node, deep=deep)
            if key in mapping:
                raise ValueError("Duplicate YAML mapping key")
            mapping[key] = self.construct_object(value_node, deep=deep)
        return mapping


def documents(text):
    return list(yaml.load_all(text, Loader=UniqueLoader))


def flow_contract(text):
    parsed = documents(text)
    if len(parsed) != 2 or not isinstance(parsed[0], dict) or parsed[0].get("appId") != "com.hackathon2027.app":
        raise ValueError("Expected Maestro appId and a separate commands document")
    commands = parsed[1]
    if not isinstance(commands, list) or not commands:
        raise ValueError("Expected nonempty Maestro flow")
    ids, variables = set(), set()
    def visit(value):
        if isinstance(value, dict):
            for key, item in value.items():
                if key == "id" and isinstance(item, str):
                    ids.add(item)
                visit(item)
        elif isinstance(value, list):
            for item in value:
                visit(item)
        elif isinstance(value, str):
            variables.update(re.findall(r"\$\{([A-Z][A-Z0-9_]*)\}", value))
    if any(not isinstance(command, (str, dict)) or isinstance(command, dict) and len(command) != 1 for command in commands):
        raise ValueError("Expected command name or single-command mapping")
    visit(commands)
    return ids, variables


def linked_flow_contract(path, root, ancestry=()):
    """Check IDs and environment bindings in an explicit flow and every local subflow."""
    root, path = root.resolve(), path.resolve()
    if not path.is_relative_to(root) or path in ancestry or path.suffix != ".yaml":
        raise ValueError("Unsafe or cyclic Maestro subflow reference")
    text = path.read_text(encoding="utf-8")
    ids, variables = flow_contract(text)
    references = set()
    def visit(value):
        if isinstance(value, dict):
            for key, item in value.items():
                if key == "runFlow":
                    target = item if isinstance(item, str) else item.get("file") if isinstance(item, dict) else None
                    if target is not None:
                        if not isinstance(target, str) or Path(target).is_absolute() or "${" in target:
                            raise ValueError("Maestro subflow must be an explicit local path")
                        references.add(target)
                visit(item)
        elif isinstance(value, list):
            for item in value:
                visit(item)
    visit(documents(text)[1])
    for target in sorted(references):
        sub_ids, sub_vars = linked_flow_contract(path.parent / target, root, (*ancestry, path))
        ids.update(sub_ids)
        variables.update(sub_vars)
    return ids, variables


def explicit_test_ids(sources):
    # Only the public testID attribute contract, not guessed text/React layout.
    return set(re.findall(r'''testID\s*=\s*["']([^"']+)["']''', sources))


def task_id_supported(selector, source):
    if not selector.startswith("task-"):
        return False
    name = selector[len("task-"):]
    literal_fields = set(re.findall(r"""\bfield\(['"]([A-Za-z][A-Za-z0-9]*)['"]""", source))
    if name in literal_fields:
        return True
    # Dynamic field array uses explicit FormValues field names and a stable ID factory.
    match = re.fullmatch(r"steps-\d+-([A-Za-z][A-Za-z0-9]*)", name)
    return bool(match and ("field(" + chr(96) + "steps.${i}." + match[1] + chr(96)) in source)


def reward_id_supported(selector, editor, field):
    # Same Field component used by B09, but only explicit B11 field declarations
    # with testPrefix="reward" and the actual ID expression are accepted.
    if not selector.startswith("reward-") or "testID={testPrefix+'-'+name.replaceAll('.','-')}" not in field:
        return False
    for declaration in re.findall(r"<Field\b[^>]*?/>", editor, re.DOTALL):
        name = re.search(r'\bname="([A-Za-z][A-Za-z0-9]*)"', declaration)
        if name and 'testPrefix="reward"' in declaration and selector == "reward-" + name.group(1):
            return True
    return False


def ui_test_sources(root):
    return "\n".join(
        path.read_text(encoding="utf-8")
        for package in ("presentation", "ui")
        for path in sorted((root / "packages" / package / "src").rglob("*.tsx"))
    )


def task_editor_source(root):
    src = root / "packages/presentation/src"
    extracted = src / "tasks/task-editor.tsx"
    legacy = src / "task-definition-screen.tsx"
    # Prefer the extracted editor if present, even if the legacy module still
    # exists as an export facade. Do not combine both dynamic-ID contracts.
    if extracted.is_file():
        return extracted.read_text(encoding="utf-8")
    if legacy.is_file():
        return legacy.read_text(encoding="utf-8")
    raise ValueError("Expected a task editor source in the extracted or legacy layout")


def check_demo_workflow(workflow, job_name, secret_name, script_name, environment_name):
    if set(workflow["on"]) != {"workflow_dispatch"}:
        raise ValueError("Demo operation must be manual-only")
    if workflow["permissions"] != {"contents": "read", "actions": "read"}:
        raise ValueError("Demo workflow needs minimal read-only GitHub permissions")
    # Every job and step must propagate failures. In particular, the exact-SHA
    # trust gate must never be bypassed by continue-on-error or conditional runs.
    for candidate in workflow["jobs"].values():
        if "continue-on-error" in candidate or any("continue-on-error" in step for step in candidate.get("steps", [])):
            raise ValueError("Demo workflow must not suppress failures")
    job = workflow["jobs"][job_name]
    if job.get("environment") != environment_name:
        raise ValueError("Provider token job must use the exact main-only deployment environment")
    guard = job.get("if", "")
    guard = guard.removeprefix("${{").removesuffix("}}").strip()
    if guard != "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected":
        raise ValueError("Demo job must require protected main")
    if any(key in workflow or key in job for key in ("defaults", "env")):
        raise ValueError("Demo workflow must not substitute global shell or execution environment")
    if job.get("runs-on") != "ubuntu-latest":
        raise ValueError("Demo workflow must use the trusted hosted runner")
    steps = job["steps"]
    checkout = steps[0]
    if set(checkout) != {"uses", "with"} or checkout.get("uses") != "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1" or checkout.get("with") != {
        "ref": "${{ github.sha }}", "persist-credentials": "false",
    }:
        raise ValueError("Demo checkout must be pinned to the workflow SHA without persistent credentials")
    gate = [i for i, step in enumerate(steps) if "python3 scripts/verify-demo-foundation.py" in step.get("run", "")]
    credential_input = workflow["on"]["workflow_dispatch"]["inputs"]["credential_source"]
    if ({key: credential_input.get(key) for key in ("required", "type", "default", "options")} != {
        "required": "true", "type": "choice", "default": "environment",
        "options": ["environment", "repository-temporary"],
    }):
        raise ValueError("Credential source must be explicit and default to environment")
    secret_ref = "${{ secrets.CRESCEDIA_" + secret_name + " }}"
    legacy_ref = "${{ secrets." + secret_name + " }}"
    if str(workflow).count(secret_ref) != 1 or str(workflow).count(legacy_ref) != 1:
        raise ValueError("Each provider secret must appear only in its designated explicit step")
    if len(gate) != 1 or gate[0] != 1:
        raise ValueError("Exact trust gate position must be preserved")
    def canonical_step(step, command, env, condition=None):
        keys = {"name", "run", "env"} | ({"if"} if condition is not None else set())
        return (set(step) == keys and
                isinstance(step["name"], str) and step["run"].strip() == command
                and step["env"] == env and step.get("if") == condition)

    if not canonical_step(steps[gate[0]], "python3 scripts/verify-demo-foundation.py", {
        "EXPECTED_SHA": "${{ inputs.expected_sha }}",
        "REF_PROTECTED": "${{ github.ref_protected }}",
        "GH_READ_TOKEN": "${{ github.token }}",
        "CREDENTIAL_SOURCE": "${{ inputs.credential_source }}",
    }):
        raise ValueError("Exact trust gate command and inputs must be preserved")

    provider_env = {"REF_PROTECTED": "${{ github.ref_protected }}"}
    provider_command = "python3 " + script_name
    if secret_name == "VERCEL_TOKEN":
        provider_env.update({"VERCEL_TEAM_ID": "${{ inputs.team_id }}", "OPERATION": "${{ inputs.operation }}",
                             "CREDENTIAL_SOURCE": "${{ inputs.credential_source }}"})
    elif secret_name == "SUPABASE_ACCESS_TOKEN":
        provider_env["MODE"] = "${{ inputs.mode }}"
        provider_command += ' --mode "$MODE"'
    else:
        raise ValueError("Unknown demo provider contract")
    if not canonical_step(steps[-2], provider_command, {**provider_env, secret_name: secret_ref},
                          "success() && inputs.credential_source == 'environment'"):
        raise ValueError("Environment provider step must be exclusive and exact")
    if not canonical_step(steps[-1], provider_command, {**provider_env, secret_name: legacy_ref},
                          "success() && inputs.credential_source == 'repository-temporary'"):
        raise ValueError("Temporary repository provider step must be exclusive and exact")
    aggregate = workflow["jobs"].get("require-preflight", {})
    aggregate_steps = aggregate.get("steps", [])
    if (set(aggregate) != {"if", "needs", "runs-on", "timeout-minutes", "steps"}
        or aggregate.get("needs") != [job_name] or aggregate.get("if") != "always()"
        or aggregate.get("runs-on") != "ubuntu-latest"
        or len(aggregate_steps) != 1
        or not canonical_step(aggregate_steps[0], 'test "$RESULT" = success', {
            "RESULT": "${{ needs." + job_name + ".result }}",
        })):
        raise ValueError("Demo workflow must fail when provider preflight is skipped or fails")


def check_encrypted_handoff(workflow):
    """Public workflow may upload only a sealed ciphertext and non-secret receipt."""
    if set(workflow["on"]) != {"workflow_dispatch"} or set(workflow["jobs"]) != {"handoff"}:
        raise ValueError("Encrypted handoff must be manual-only")
    if workflow.get("permissions") != {"contents": "read", "actions": "read"}:
        raise ValueError("Encrypted handoff permissions must be read-only")
    inp = workflow["on"]["workflow_dispatch"]["inputs"]
    if inp.get("ciphertext_delivery_approved", {}).get("default") != "false":
        raise ValueError("Ciphertext delivery must default to no approval")
    job = workflow["jobs"]["handoff"]
    if job.get("if") != "github.ref == 'refs/heads/main' && inputs.ciphertext_delivery_approved == true":
        raise ValueError("Require explicit ciphertext approval on main")
    steps = job["steps"]
    if "continue-on-error" in job or any("continue-on-error" in step for step in steps):
        raise ValueError("Encrypted handoff failures must propagate")
    if len(steps) != 7 or steps[-2].get("run") != "bash scripts/build-android-demo-encrypted.sh" or "if" in steps[-2]:
        raise ValueError("Require the validated encrypted APK build")
    upload = steps[-1]
    if (upload.get("uses") != "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9"
            or "if" in upload or upload.get("with", {}) != {
                "name": "crescedia-encrypted-handoff",
                "path": "${{ runner.temp }}/crescedia-encrypted-delivery/delivery.cms\n${{ runner.temp }}/crescedia-encrypted-delivery/receipt.json\n",
                "if-no-files-found": "error", "retention-days": "1", "compression-level": "0",
            } or any("upload-artifact" in step.get("uses", "") for step in steps[:-1])):
        raise ValueError("Only explicit encrypted files and receipt may be uploaded for one day")
    if "secrets." in str(workflow):
        raise ValueError("Encrypted Android workflow must not use provider secrets")


def check_foundation_dependencies(jobs):
    # Android and Web have independent runners, disposable backends and builds.
    # Start Android after static guards; native/database/Web remain required by the aggregate.
    expected = {
        "workspace": {"docs", "preflight", "database"},
        "android": {"docs", "preflight"},
        "ci-required": {"docs", "preflight", "workspace", "native-unit", "database", "android"},
    }
    for job, dependencies in expected.items():
        needs = jobs[job]["needs"]
        if not isinstance(needs, list) or set(needs) != dependencies or len(needs) != len(dependencies):
            raise ValueError("Required workflow dependency graph changed: " + job)
    if jobs["ci-required"].get("if") != "${{ always() }}":
        raise ValueError("Required aggregate must evaluate failed and skipped jobs")


def check_sources():
    files = sorted((ROOT / "supabase").rglob("*.sql"))
    if not files:
        raise ValueError("No SQL files")
    for path in files:
        try:
            parse_sql(path.read_text(encoding="utf-8"))
        except Exception as exc:
            # No SQL text or values in CI output; parser position only if available.
            raise ValueError(f"SQL parse failed: {path.relative_to(ROOT)}, {type(exc).__name__}") from None

    workflow_docs = {}
    for path in sorted((ROOT / ".github/workflows").glob("*.yml")):
        parsed = documents(path.read_text(encoding="utf-8"))
        if len(parsed) != 1 or not isinstance(parsed[0], dict):
            raise ValueError(f"Invalid workflow document: {path.name}")
        workflow_docs[path.name] = parsed[0]
    foundation = workflow_docs["foundation.yml"]
    android = workflow_docs["android-foundation.yml"]
    jobs = foundation["jobs"]
    check_foundation_dependencies(jobs)
    if jobs["android"]["uses"] != "./.github/workflows/android-foundation.yml" or set(android["on"]) != {"workflow_call"}:
        raise ValueError("Android must execute in the same gated workflow")
    if "workflow_dispatch" not in foundation["on"] or "pull_request" not in foundation["on"] or "push" not in foundation["on"]:
        raise ValueError("Required workflow entrypoint removed")
    if any(workflow["permissions"] != {"contents": "read"} for workflow in (foundation, android)):
        raise ValueError("CI permissions must be read-only")
    for workflow in (foundation, android):
        for job in workflow["jobs"].values():
            if "continue-on-error" in job or any("continue-on-error" in step for step in job.get("steps", [])):
                raise ValueError("Foundation and Android mandatory jobs must propagate failures")
    for workflow_name, job, secret, script, environment in (
        ("vercel-demo-preflight.yml", "verify", "VERCEL_TOKEN", "scripts/preflight-vercel-demo.py", "crescedia-vercel-preflight"),
        ("supabase-demo-preflight.yml", "preflight", "SUPABASE_ACCESS_TOKEN", "scripts/preflight-supabase-demo.py", "crescedia-supabase-preflight"),
    ):
        check_demo_workflow(workflow_docs[workflow_name], job, secret, script, environment)

    # Additional provider workflows must pass independent exact-contract
    # verifiers before their scoped references are permitted.
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-vercel-demo-release.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-vercel-demo-preview.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-vercel-pr-preview.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/auto-preview-vercel-demo.py"), "self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/preview-prebuilt.py"), "self-test"],
                   cwd=ROOT, check=True, env={}, timeout=30)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-vercel-auto-release.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/auto-release-vercel-demo.py"), "self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-supabase-demo-apply.py")],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-supabase-auto-apply.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-migration-authorization-manifest.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/auto-apply-supabase-demo.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run([sys.executable, str(ROOT / "scripts/verify-native-autonomy-rehearsal.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    for workflow_name, workflow in workflow_docs.items():
        for name, allowed in (
            ("VERCEL_TOKEN", {"vercel-demo-preflight.yml", "vercel-demo-release.yml", "vercel-demo-preview.yml", "vercel-pr-preview.yml"}),
            ("SUPABASE_ACCESS_TOKEN", {"supabase-demo-preflight.yml", "supabase-demo-apply.yml", "supabase-demo-auto-apply.yml"}),
            ("PRODUCTION_VERCEL_TOKEN", {"vercel-demo-auto-release.yml"}),
        ):
            if workflow_name not in allowed and (
                "${{ secrets." + name + " }}" in str(workflow) or
                "${{ secrets.CRESCEDIA_" + name + " }}" in str(workflow)
            ):
                raise ValueError("Provider secret reference outside the dedicated environment workflow")
    check_encrypted_handoff(workflow_docs["android-encrypted-handoff.yml"])
    for filename in ("build-android-demo-private.sh", "build-android-demo-encrypted.sh"):
        subprocess.run(["bash", "-n", str(ROOT / "scripts" / filename)],
                       cwd=ROOT, check=True, env={}, timeout=20)
    subprocess.run(["bash", str(ROOT / "scripts/build-android-demo-private.sh"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=20)
    import ast
    ast.parse((ROOT / "scripts/decrypt-android-demo-private.py").read_text(encoding="utf-8"))
    subprocess.run([sys.executable, str(ROOT / "scripts/decrypt-android-demo-private.py"), "--self-test"],
                   cwd=ROOT, check=True, env={}, timeout=60)
    for script in ("verify-demo-foundation.py", "preflight-vercel-demo.py", "preflight-supabase-demo.py",
                   "apply-supabase-demo.py", "release-vercel-demo.py", "preview-vercel-demo.py", "verify-android-demo-private.py"):
        subprocess.run([sys.executable, str(ROOT / "scripts" / script), "--self-test"],
                       cwd=ROOT, check=True, env={}, timeout=20)
    static = explicit_test_ids(ui_test_sources(ROOT))
    task_source = task_editor_source(ROOT)
    reward_editor = (ROOT / "packages/presentation/src/rewards/reward-editor.tsx").read_text(encoding="utf-8")
    reward_field = (ROOT / "packages/presentation/src/task-groups/field.tsx").read_text(encoding="utf-8")
    smoke = (ROOT / "scripts/android-foundation-smoke.sh").read_text(encoding="utf-8")
    # Extract explicit -e KEY=value bindings from the invocation of each flow.
    commands = re.sub(r"\\\n\s*", " ", smoke).splitlines()
    flows = sorted((ROOT / ".maestro").glob("*.yaml"))
    if not flows:
        raise ValueError("No Maestro flows")
    for path in flows:
        ids, variables = linked_flow_contract(path, ROOT / ".maestro")
        call = [line for line in commands if re.search(r"\bmaestro test\b", line) and ".maestro/" + path.name in line]
        if len(call) != 1:
            raise ValueError(f"Expected one explicit smoke invocation: {path.name}")
        bindings = set(re.findall(r'''-e\s+["']?([A-Z][A-Z0-9_]*)=''', call[0]))
        if variables - bindings:
            raise ValueError(f"Unbound Maestro fixture variables: {path.name}: {sorted(variables - bindings)}")
        missing = sorted(i for i in ids if i not in static and not task_id_supported(i, task_source)
                         and not reward_id_supported(i, reward_editor, reward_field))
        if missing:
            raise ValueError(f"Unknown explicit testIDs: {path.name}: {missing}")
    print(f"Preflight: {len(files)} SQL sources, {len(workflow_docs)} workflows, {len(flows)} Maestro flows; explicit ID/env contracts consistent.")


def self_test():
    def rejects(fn, value):
        try:
            fn(value)
        except Exception:
            return
        raise AssertionError("Expected rejection")
    parse_sql("SELECT $body$ok$body$;")
    rejects(parse_sql, "SELECT $outer$ unterminated $other$;")
    rejects(documents, "jobs:\n  a: 1\n  a: 2")
    rejects(flow_contract, "appId: wrong\n---\n- launchApp")
    rejects(flow_contract, "appId: com.hackathon2027.app\n---\n{}")
    ids, env = flow_contract("appId: com.hackathon2027.app\n---\n- tapOn:\n    id: guardian-email\n- inputText: ${B04_EMAIL}")
    assert ids == {"guardian-email"} and env == {"B04_EMAIL"}
    assert explicit_test_ids('<AccessField testID="guardian-email"/>') == {"guardian-email"}
    assert not task_id_supported("task-unknown", "field('title', 'Title')")
    assert task_id_supported("task-title", "field('title', 'Title')")
    reward_editor = '<Field name="title" testPrefix="reward"/><Field name="cost" testPrefix="reward"/>'
    reward_field = "testID={testPrefix+'-'+name.replaceAll('.','-')}"
    assert reward_id_supported("reward-title", reward_editor, reward_field)
    assert reward_id_supported("reward-cost", reward_editor, reward_field)
    assert not reward_id_supported("reward-unknown", reward_editor, reward_field)
    assert not reward_id_supported("reward-cost", reward_editor.replace('testPrefix="reward"','testPrefix="group"'), reward_field)
    assert not reward_id_supported("reward-title", reward_editor, 'testID={name}')
    from tempfile import TemporaryDirectory
    with TemporaryDirectory() as directory:
        root = Path(directory)
        legacy = root / "packages/presentation/src/task-definition-screen.tsx"
        extracted = root / "packages/presentation/src/tasks/task-editor.tsx"
        nested = root / "packages/ui/src/components/nested.tsx"
        rejects(task_editor_source, root)
        for path in (legacy, extracted, nested):
            path.parent.mkdir(parents=True, exist_ok=True)
        legacy.write_text('field("legacyTitle", "Title")', encoding="utf-8")
        assert task_id_supported("task-legacyTitle", task_editor_source(root))
        assert not task_id_supported("task-extractedTitle", task_editor_source(root))
        extracted.write_text('field("extractedTitle", "Title")\nfield(`steps.${i}.label`, "Step")\n<X testID="editor-root"/>', encoding="utf-8")
        nested.write_text('<X testID="nested-ui"/>', encoding="utf-8")
        assert task_id_supported("task-extractedTitle", task_editor_source(root))
        assert task_id_supported("task-steps-2-label", task_editor_source(root))
        assert not task_id_supported("task-legacyTitle", task_editor_source(root))
        assert not task_id_supported("task-steps-2-unknown", task_editor_source(root))
        assert explicit_test_ids(ui_test_sources(root)) == {"editor-root", "nested-ui"}
        legacy.unlink()
        assert task_id_supported("task-extractedTitle", task_editor_source(root))
        extracted.unlink()
        rejects(task_editor_source, root)
    with TemporaryDirectory() as directory:
        root = Path(directory) / ".maestro"
        sub = root / "subflows"
        sub.mkdir(parents=True)
        first = root / "main.yaml"
        helper = sub / "helper.yaml"
        first.write_text('appId: com.hackathon2027.app\n---\n- runFlow: subflows/helper.yaml\n', encoding="utf-8")
        helper.write_text('appId: com.hackathon2027.app\n---\n- tapOn:\n    id: routine-calendar-prev\n- assertVisible: "${FIXTURE_DAY}"\n', encoding="utf-8")
        assert linked_flow_contract(first, root) == ({"routine-calendar-prev"}, {"FIXTURE_DAY"})
        helper.write_text('appId: com.hackathon2027.app\n---\n- runFlow: ../main.yaml\n', encoding="utf-8")
        rejects(lambda p: linked_flow_contract(p, root), first)
        helper.write_text('appId: com.hackathon2027.app\n---\n- runFlow: ../../outside.yaml\n', encoding="utf-8")
        rejects(lambda p: linked_flow_contract(p, root), first)
        first.write_text('appId: com.hackathon2027.app\n---\n- runFlow: "${UNTRUSTED_FLOW}"\n', encoding="utf-8")
        rejects(lambda p: linked_flow_contract(p, root), first)
    from copy import deepcopy
    foundation_jobs = documents((ROOT / ".github/workflows/foundation.yml").read_text())[0]["jobs"]
    check_foundation_dependencies(foundation_jobs)
    for job, dependency, add in (
        ("android", "workspace", True),
        ("android", "native-unit", True),
        ("android", "database", True),
        ("android", "docs", False),
        ("android", "preflight", False),
        ("workspace", "database", False),
        ("ci-required", "workspace", False),
        ("ci-required", "native-unit", False),
        ("ci-required", "database", False),
        ("ci-required", "android", False),
    ):
        unsafe = deepcopy(foundation_jobs)
        if add:
            unsafe[job]["needs"].append(dependency)
        else:
            unsafe[job]["needs"].remove(dependency)
        rejects(check_foundation_dependencies, unsafe)
    unsafe = deepcopy(foundation_jobs)
    unsafe["ci-required"]["if"] = "false"
    rejects(check_foundation_dependencies, unsafe)
    demo = documents((ROOT / ".github/workflows/vercel-demo-preflight.yml").read_text())[0]
    args = ("verify", "VERCEL_TOKEN", "scripts/preflight-vercel-demo.py", "crescedia-vercel-preflight")
    check_demo_workflow(demo, *args)
    unsafe = deepcopy(demo); unsafe["on"]["pull_request"] = {}
    rejects(lambda value: check_demo_workflow(value, *args), unsafe)
    unsafe = deepcopy(demo); unsafe["jobs"]["verify"]["if"] = "true"
    rejects(lambda value: check_demo_workflow(value, *args), unsafe)
    unsafe = deepcopy(demo); unsafe["jobs"]["verify"]["steps"].reverse()
    rejects(lambda value: check_demo_workflow(value, *args), unsafe)
    unsafe = deepcopy(demo); unsafe["jobs"].pop("require-preflight")
    rejects(lambda value: check_demo_workflow(value, *args), unsafe)
    # Negative tests apply to both providers, including aggregate jobs.
    for filename, job_name, secret_name, script_name, environment in (
        ("vercel-demo-preflight.yml", "verify", "VERCEL_TOKEN", "scripts/preflight-vercel-demo.py", "crescedia-vercel-preflight"),
        ("supabase-demo-preflight.yml", "preflight", "SUPABASE_ACCESS_TOKEN", "scripts/preflight-supabase-demo.py", "crescedia-supabase-preflight"),
    ):
        base = documents((ROOT / ".github/workflows" / filename).read_text())[0]
        args = (job_name, secret_name, script_name, environment)
        check_demo_workflow(base, *args)
        def reject_demo(value):
            rejects(lambda value: check_demo_workflow(value, *args), value)
        unsafe = deepcopy(base); unsafe["jobs"][job_name].pop("environment")
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["environment"] = "default"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["continue-on-error"] = "true"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["continue-on-error"] = "true"
        reject_demo(unsafe)
        for step_index, step in enumerate(base["jobs"][job_name]["steps"]):
            if "verify-demo-foundation.py" in step.get("run", "") or script_name in step.get("run", "") and secret_name in step.get("env", {}):
                unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][step_index]["continue-on-error"] = "true"
                reject_demo(unsafe)
                unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][step_index]["if"] = "always()"
                reject_demo(unsafe)
                if secret_name in step.get("env", {}):
                    unsafe = deepcopy(base)
                    current = step["env"][secret_name]
                    alternate = "${{ secrets." + secret_name + " }}" if "CRESCEDIA_" in current else "${{ secrets.CRESCEDIA_" + secret_name + " }}"
                    unsafe["jobs"][job_name]["steps"][step_index]["env"][secret_name] = alternate
                    reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["on"]["workflow_dispatch"]["inputs"]["credential_source"]["default"] = "repository-temporary"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["on"]["workflow_dispatch"]["inputs"].pop("credential_source")
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][-1]["if"] = "success() && inputs.credential_source == 'environment'"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][-1]["if"] = "success() && (inputs.credential_source == 'repository-temporary' || inputs.credential_source == 'environment')"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][-2].pop("if")
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][-1]["env"][secret_name] = "${{ secrets." + secret_name + " || secrets.CRESCEDIA_" + secret_name + " }}"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"].pop()
        reject_demo(unsafe)
        trust_index = 1
        provider_index = len(base["jobs"][job_name]["steps"])-1
        for index, replacement in (
            (trust_index, "python3 scripts/verify-demo-foundation.py --self-test"),
            (trust_index, "python3 scripts/verify-demo-foundation.py || true"),
            (provider_index, "python3 " + script_name + " --self-test"),
            (provider_index, base["jobs"][job_name]["steps"][provider_index]["run"].strip() + " || true"),
        ):
            unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][index]["run"] = replacement
            reject_demo(unsafe)
        for key in ("EXPECTED_SHA", "REF_PROTECTED", "GH_READ_TOKEN", "CREDENTIAL_SOURCE"):
            unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][trust_index]["env"].pop(key)
            reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][trust_index]["env"]["EXPECTED_SHA"] = "${{ github.sha }}"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][trust_index]["shell"] = "bash {0}"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["defaults"] = {"run": {"shell": "bash {0}"}}
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][provider_index]["env"]["REF_PROTECTED"] = "true"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"][job_name]["steps"][provider_index]["shell"] = "bash {0}"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"][0]["run"] = 'test "$RESULT" = success || true'
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"][0]["env"].pop("RESULT")
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"][0]["env"]["RESULT"] = "success"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"][0]["if"] = "false"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"][0]["shell"] = "bash {0}"
        reject_demo(unsafe)
        unsafe = deepcopy(base); unsafe["jobs"]["require-preflight"]["steps"].append({"run": "true"})
        reject_demo(unsafe)
    encrypted = documents((ROOT / ".github/workflows/android-encrypted-handoff.yml").read_text())[0]
    check_encrypted_handoff(encrypted)
    for path in ("*.apk", "${{ runner.temp }}/**", "${{ runner.temp }}/crescedia-encrypted-delivery/delivery.cms"):
        unsafe = deepcopy(encrypted)
        unsafe["jobs"]["handoff"]["steps"][-1]["with"]["path"] = path
        rejects(check_encrypted_handoff, unsafe)
    unsafe = deepcopy(encrypted); unsafe["jobs"]["handoff"]["steps"][-1]["if"] = "always()"
    rejects(check_encrypted_handoff, unsafe)
    unsafe = deepcopy(encrypted); unsafe["on"]["workflow_dispatch"]["inputs"]["ciphertext_delivery_approved"]["default"] = "true"
    rejects(check_encrypted_handoff, unsafe)
    print("Preflight self-tests passed (SQL delimiter, duplicate YAML, invalid flow, ID/env contracts).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    if parser.parse_args().self_test:
        self_test()
    check_sources()
