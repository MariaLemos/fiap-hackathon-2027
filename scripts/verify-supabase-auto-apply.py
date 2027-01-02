"""Static contract for the protected native migration workflow."""
import argparse
from copy import deepcopy
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/supabase-demo-auto-apply.yml"
EXPECTED = yaml.load(r"""name: Supabase demo migration apply (protected native)
on:
  workflow_run:
    workflows: ["Foundation validation"]
    types: [completed]
    branches: [main]
permissions: {}
concurrency:
  group: crescedia-supabase-demo-preflight
  cancel-in-progress: false
jobs:
  scope:
    if: ${{ github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push' && github.event.workflow_run.head_branch == 'main' && github.event.workflow_run.head_repository.full_name == github.repository && github.ref == 'refs/heads/main' && github.ref_protected }}
    runs-on: ubuntu-latest
    timeout-minutes: 4
    permissions:
      contents: read
      actions: read
    outputs:
      active: ${{ steps.manifest.outputs.active }}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          fetch-depth: 2
          persist-credentials: false
      - name: Verify active exact authorization without provider
        id: manifest
        env:
          GH_READ_TOKEN: ${{ github.token }}
          REF_PROTECTED: ${{ github.ref_protected }}
        shell: bash
        run: |
          if git diff --quiet HEAD^ HEAD -- .github/migration-authorization.json; then
            echo 'active=false' >> "$GITHUB_OUTPUT"
            exit 0
          else
            rc=$?
            test "$rc" = 1
          fi
          python3 scripts/auto-apply-supabase-demo.py --proof
          echo 'active=true' >> "$GITHUB_OUTPUT"
  apply:
    needs: [scope]
    if: ${{ needs.scope.result == 'success' && needs.scope.outputs.active == 'true' }}
    environment: crescedia-supabase-preflight
    runs-on: ubuntu-latest
    timeout-minutes: 20
    permissions:
      contents: read
      actions: read
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          ref: ${{ github.sha }}
          fetch-depth: 2
          persist-credentials: false
      - name: Recheck scope before provider and test exact shared verifier
        env:
          GH_READ_TOKEN: ${{ github.token }}
          REF_PROTECTED: ${{ github.ref_protected }}
        run: |
          python3 scripts/verify-migration-authorization-manifest.py --self-test
          python3 scripts/auto-apply-supabase-demo.py --self-test
          python3 scripts/apply-supabase-demo.py --self-test
          python3 scripts/auto-apply-supabase-demo.py --proof
      - uses: supabase/setup-cli@689adcfb80d947100a1eab127289b97d1fb07b13
        with:
          version: '3.8.0'
      - name: Apply exact approved suffix or verify already-applied lineage
        env:
          GH_READ_TOKEN: ${{ github.token }}
          REF_PROTECTED: ${{ github.ref_protected }}
          SUPABASE_ACCESS_TOKEN: ${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}
        run: python3 scripts/auto-apply-supabase-demo.py
  require-preflight:
    if: ${{ always() && needs.scope.outputs.active == 'true' }}
    needs: [scope, apply]
    runs-on: ubuntu-latest
    timeout-minutes: 2
    steps:
      - name: Reject incomplete or failed remote verification
        env:
          SCOPE: ${{ needs.scope.result }}
          APPLY: ${{ needs.apply.result }}
        run: test "$SCOPE" = success && test "$APPLY" = success
""", Loader=yaml.BaseLoader)


def verify(workflow):
    if workflow != EXPECTED:
        raise ValueError("Unsafe or unexpected protected native migration workflow.")
    if str(workflow).count("${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}") != 1:
        raise ValueError("Unexpected migration credential scope.")


def self_test(workflow):
    verify(workflow)
    def reject(change):
        candidate = deepcopy(workflow)
        change(candidate)
        try:
            verify(candidate)
        except ValueError:
            return
        raise AssertionError("Expected native migration workflow refusal.")
    reject(lambda c: c["on"].update({"pull_request_target": {}}))
    reject(lambda c: c["on"]["workflow_run"]["workflows"].append("Other"))
    reject(lambda c: c["on"]["workflow_run"]["branches"].append("develop"))
    reject(lambda c: c["permissions"].update({"contents": "write"}))
    reject(lambda c: c["concurrency"].update({"cancel-in-progress": "true"}))
    reject(lambda c: c["concurrency"].update({"group": "other"}))
    reject(lambda c: c["jobs"]["scope"].update({"if": "true"}))
    reject(lambda c: c["jobs"]["scope"]["steps"][0]["with"].update({"fetch-depth": "1"}))
    reject(lambda c: c["jobs"]["scope"]["steps"][0]["with"].update({"persist-credentials": "true"}))
    reject(lambda c: c["jobs"]["scope"]["steps"][1]["env"].update({"SUPABASE_ACCESS_TOKEN": "${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}"}))
    reject(lambda c: c["jobs"]["scope"]["steps"][1].update({"run": "echo active=true >> $GITHUB_OUTPUT"}))
    reject(lambda c: c["jobs"]["apply"].pop("environment"))
    reject(lambda c: c["jobs"]["apply"].update({"environment": "other"}))
    reject(lambda c: c["jobs"]["apply"].update({"if": "true"}))
    reject(lambda c: c["jobs"]["apply"]["permissions"].update({"actions": "write"}))
    reject(lambda c: c["jobs"]["apply"]["steps"][1]["env"].update({"SUPABASE_ACCESS_TOKEN": "${{ secrets.CRESCEDIA_SUPABASE_ACCESS_TOKEN }}"}))
    reject(lambda c: c["jobs"]["apply"]["steps"][1].update({"run": "true"}))
    reject(lambda c: c["jobs"]["apply"]["steps"][2]["with"].update({"version": "latest"}))
    reject(lambda c: c["jobs"]["apply"]["steps"][-1]["env"].update({"SUPABASE_ACCESS_TOKEN": "${{ secrets.SUPABASE_ACCESS_TOKEN }}"}))
    reject(lambda c: c["jobs"]["apply"]["steps"][-1].update({"run": "supabase db push"}))
    reject(lambda c: c["jobs"]["require-preflight"].update({"if": "true"}))
    reject(lambda c: c["jobs"]["require-preflight"].update({"needs": ["apply"]}))
    reject(lambda c: c["jobs"]["require-preflight"]["steps"][0].update({"run": "true"}))
    print("Protected native migration workflow exact contract and 23 negative tests passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    workflow = yaml.load(WORKFLOW.read_text(encoding="utf-8"), Loader=yaml.BaseLoader)
    self_test(workflow) if args.self_test else verify(workflow)
