"""Fail-fast source checks; PostgreSQL and the actual Android run remain authoritative."""
import argparse
import re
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
    required = {"docs", "preflight", "workspace", "native-unit", "database", "android"}
    if set(jobs["ci-required"]["needs"]) != required or set(jobs["android"]["needs"]) != required - {"android"}:
        raise ValueError("Required workflow dependency graph changed")
    if jobs["android"]["uses"] != "./.github/workflows/android-foundation.yml" or set(android["on"]) != {"workflow_call"}:
        raise ValueError("Android must execute in the same gated workflow")
    if "workflow_dispatch" not in foundation["on"] or "pull_request" not in foundation["on"] or "push" not in foundation["on"]:
        raise ValueError("Required workflow entrypoint removed")
    if any(workflow["permissions"] != {"contents": "read"} for workflow in (foundation, android)):
        raise ValueError("CI permissions must be read-only")
    sources = "\n".join(path.read_text(encoding="utf-8") for package in ("presentation", "ui") for path in (ROOT / "packages" / package / "src").glob("*.tsx"))
    static = explicit_test_ids(sources)
    task_source = (ROOT / "packages/presentation/src/task-definition-screen.tsx").read_text(encoding="utf-8")
    smoke = (ROOT / "scripts/android-foundation-smoke.sh").read_text(encoding="utf-8")
    # Extract explicit -e KEY=value bindings from the invocation of each flow.
    commands = re.sub(r"\\\n\s*", " ", smoke).splitlines()
    flows = sorted((ROOT / ".maestro").glob("*.yaml"))
    if not flows:
        raise ValueError("No Maestro flows")
    for path in flows:
        ids, variables = flow_contract(path.read_text(encoding="utf-8"))
        call = [line for line in commands if re.search(r"\bmaestro test\b", line) and ".maestro/" + path.name in line]
        if len(call) != 1:
            raise ValueError(f"Expected one explicit smoke invocation: {path.name}")
        bindings = set(re.findall(r'''-e\s+["']?([A-Z][A-Z0-9_]*)=''', call[0]))
        if variables - bindings:
            raise ValueError(f"Unbound Maestro fixture variables: {path.name}: {sorted(variables - bindings)}")
        missing = sorted(i for i in ids if i not in static and not task_id_supported(i, task_source))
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
    print("Preflight self-tests passed (SQL delimiter, duplicate YAML, invalid flow, ID/env contracts).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    if parser.parse_args().self_test:
        self_test()
    check_sources()
