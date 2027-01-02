"""Exact semantic contract for the manual Supabase demo apply workflow."""
import copy
import importlib.util
from pathlib import Path
import sys
import yaml

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/supabase-demo-apply.yml"

# This canonical contract is deliberately independent of the actual workflow:
# no additional trigger, step, job, environment, token, flag or input may be added.
# Descriptive labels can change only together with this reviewed contract.
EXPECTED_YAML = r'''
name: Supabase demo migration apply (manual)

on:
  workflow_dispatch:
    inputs:
      expected_sha:
        description: Full protected main SHA already green in Foundation
        required: true
        type: string
      expected_pending:
        description: Approved ordered pending migration versions, comma-separated; none for verification only
        required: true
        type: string
      approval:
        description: Explicit migration approval; enter APPLY zoaxysnhxpksiwcyrpco
        required: true
        type: string
      credential_source:
        description: Environment by default; temporary repository token only while explicitly authorized
        required: true
        type: choice
        options:
          - environment
          - repository-temporary
        default: environment

permissions:
  contents: read
  actions: read

concurrency:
  group: crescedia-supabase-demo-preflight
  cancel-in-progress: false

jobs:
  apply:
    if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && github.ref_protected
    environment: crescedia-supabase-preflight
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          persist-credentials: false
      - name: Verify same protected main SHA and all seven Foundation checks
        env:
          EXPECTED_SHA: ${{ inputs.expected_sha }}
          REF_PROTECTED: ${{ github.ref_protected }}
          GH_READ_TOKEN: ${{ github.token }}
          CREDENTIAL_SOURCE: ${{ inputs.credential_source }}
        run: python3 scripts/verify-demo-foundation.py
      - name: Verify apply negative cases without provider access
        run: python3 scripts/apply-supabase-demo.py --self-test
      - name: Install pinned Supabase CLI
        uses: supabase/setup-cli@689adcfb80d947100a1eab127289b97d1fb07b13
        with:
          version: '3.8.0'
      - name: Apply approved migration suffix with environment token
        if: success() && inputs.credential_source == 'environment'
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}
          REF_PROTECTED: ${{ github.ref_protected }}
          APPROVAL: ${{ inputs.approval }}
          EXPECTED_PENDING: ${{ inputs.expected_pending }}
        run: python3 scripts/apply-supabase-demo.py
      - name: Apply approved migration suffix with authorized temporary repository token
        if: success() && inputs.credential_source == 'repository-temporary'
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
          REF_PROTECTED: ${{ github.ref_protected }}
          APPROVAL: ${{ inputs.approval }}
          EXPECTED_PENDING: ${{ inputs.expected_pending }}
        run: python3 scripts/apply-supabase-demo.py
  require-preflight:
    if: always()
    needs: [apply]
    runs-on: ubuntu-latest
    timeout-minutes: 2
    steps:
      - name: Reject failed, cancelled, or skipped verification
        env:
          RESULT: ${{ needs.apply.result }}
        run: test "$RESULT" = success
'''


class StrictLoader(yaml.BaseLoader):
    """Keep GitHub's YAML 'on' string and reject duplicate keys."""


def mapping(loader, node):
    result = {}
    for key_node, value_node in node.value:
        key = loader.construct_object(key_node)
        if not isinstance(key, str) or key in result:
            raise ValueError("Invalid or duplicate workflow key")
        result[key] = loader.construct_object(value_node)
    return result


StrictLoader.add_constructor(yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, mapping)


def parse(source):
    return yaml.load(source, Loader=StrictLoader)


EXPECTED = parse(EXPECTED_YAML)


def verify(workflow):
    if workflow != EXPECTED:
        raise ValueError("Supabase apply workflow differs from reviewed exact contract")
    # Exact equality includes manual trigger, explicit approval and expected
    # ordered suffix, protected main/SHA and Foundation gate, pinned checkout
    # and CLI, token source guards, no fallback, one apply job, same concurrency
    # group as dry-run, and always-run failure propagator.


def verify_schema_source():
    module_path = ROOT / "scripts/apply-supabase-demo.py"
    spec = importlib.util.spec_from_file_location("supabase_apply_candidate", module_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    try:
        from pglast import parse_sql
    except ImportError:
        print("Schema SQL parser unavailable in this environment; runtime check still required.")
        return
    queries = [module.schema_query(versions) for versions in (module.B04_VERSIONS, module.B09_VERSIONS, module.B10_VERSIONS, module.B05_DEMO_VERSIONS, module.CRON_VERSIONS, module.B11_VERSIONS,module.B14_VERSIONS)]
    if len(set(queries)) != 7:
        raise ValueError("Distinct exact B04, B09, B10, B05 demo, Cron, B11 and B14 schema validation queries required")
    for query in queries:
        statements = parse_sql(query)
        if len(statements) != 1 or type(statements[0].stmt).__name__ != "SelectStmt":
            raise ValueError("Remote schema validation must be one read-only SELECT per migration lineage")
    print("All seven exact B04, B09, B10, B05 demo, Cron, B11 and B14 schema validation SQL queries parsed as a single SELECT.")


def self_test():
    verify(copy.deepcopy(EXPECTED))
    def reject(mutator):
        candidate=copy.deepcopy(EXPECTED)
        mutator(candidate)
        try:
            verify(candidate)
        except ValueError:
            return
        raise AssertionError("Unsafe apply workflow mutation was accepted")
    reject(lambda w:w["on"].update({"push":{}}))
    reject(lambda w:w["on"]["workflow_dispatch"]["inputs"].pop("approval"))
    reject(lambda w:w["on"]["workflow_dispatch"]["inputs"].pop("expected_pending"))
    reject(lambda w:w["on"]["workflow_dispatch"]["inputs"]["credential_source"].update({"default":"repository-temporary"}))
    reject(lambda w:w["jobs"]["apply"].update({"if":"always()"}))
    reject(lambda w:w["jobs"]["apply"]["steps"][0]["with"].update({"persist-credentials":"true"}))
    reject(lambda w:w["jobs"]["apply"]["steps"][1]["env"].pop("CREDENTIAL_SOURCE"))
    reject(lambda w:w["jobs"]["apply"]["steps"].pop(1))
    reject(lambda w:w["jobs"]["apply"]["steps"].insert(1,w["jobs"]["apply"]["steps"].pop()))
    reject(lambda w:w["jobs"]["apply"]["steps"][-2].update({"if":"always()"}))
    reject(lambda w:w["jobs"]["apply"]["steps"][-1]["env"].update({"SUPABASE_ACCESS_TOKEN":"${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}"}))
    reject(lambda w:w["jobs"]["apply"]["steps"][-2]["env"].pop("APPROVAL"))
    reject(lambda w:w["jobs"]["apply"]["steps"][-1]["env"].pop("EXPECTED_PENDING"))
    reject(lambda w:w["jobs"]["apply"]["steps"][-1].update({"run":"supabase db push --yes"}))
    reject(lambda w:w["jobs"]["apply"].update({"continue-on-error":"true"}))
    reject(lambda w:w["concurrency"].update({"cancel-in-progress":"true"}))
    reject(lambda w:w["jobs"]["require-preflight"].update({"if":"success()"}))
    reject(lambda w:w["jobs"]["require-preflight"]["steps"][0].update({"run":"true"}))
    try:
        parse("name: one\nname: two\n")
    except ValueError:
        pass
    else:
        raise AssertionError("Duplicate YAML key accepted")
    print("Supabase demo apply exact workflow negative tests passed.")


if __name__ == "__main__":
    try:
        verify(parse(WORKFLOW.read_text(encoding="utf-8")))
        self_test()
        verify_schema_source()
        print("Supabase demo apply workflow contract verified.")
    except Exception as exc:
        raise SystemExit("Supabase apply verifier failed: " + type(exc).__name__) from None
