#!/usr/bin/env python3
"""Protected native automation: exact approved manifest, one write at most."""
import argparse
import importlib.util
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT/'scripts'/filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

native = load('native_origin','verify-native-autonomy-rehearsal.py')
manifest = load('migration_manifest','verify-migration-authorization-manifest.py')
apply = load('existing_apply','apply-supabase-demo.py')


def require(condition):
    if not condition:
        raise ValueError('native migration gate rejected')


AUTO_PATH = '.github/workflows/supabase-demo-auto-apply.yml'
AUTO_WORKFLOW_SHA256 = 'ded5c79aa905dbc36b24842b3638b8f9871dde3d0d9560c36a21868f3b573aa1'


def own_workflow(env, fetch, root):
    import hashlib,re
    expected_ref=manifest.REPO+'/'+AUTO_PATH+'@refs/heads/main'
    require(env.get('GITHUB_WORKFLOW_REF')==expected_ref)
    require(env.get('GITHUB_WORKFLOW_SHA')==env.get('GITHUB_SHA'))
    require(hashlib.sha256((root/AUTO_PATH).read_bytes()).hexdigest()==AUTO_WORKFLOW_SHA256)
    require(re.fullmatch(r'[1-9][0-9]*',env.get('GITHUB_RUN_ID','')) is not None
            and re.fullmatch(r'[1-9][0-9]*',env.get('GITHUB_RUN_ATTEMPT','')) is not None)
    meta=fetch('/actions/workflows/supabase-demo-auto-apply.yml')
    run=fetch('/actions/runs/'+env['GITHUB_RUN_ID'])
    require(meta['path']==AUTO_PATH and meta['state']=='active' and run['workflow_id']==meta['id']
            and run['path']==AUTO_PATH and run['id']==int(env['GITHUB_RUN_ID'])
            and run['run_attempt']==int(env['GITHUB_RUN_ATTEMPT']) and run['event']=='workflow_run'
            and run['head_branch']=='main' and run['head_sha']==env['GITHUB_SHA']
            and run['repository']['full_name']==manifest.REPO and run['head_repository']['full_name']==manifest.REPO
            and run['status']=='in_progress')


def proof(env=os.environ, fetch=native.get, root=ROOT):
    native.check_contract()
    require(env.get('GITHUB_ACTIONS') == 'true' and env.get('GITHUB_EVENT_NAME') == 'workflow_run')
    own_workflow(env, fetch, root)
    with open(env['GITHUB_EVENT_PATH'], 'rb') as f:
        raw = f.read(4_000_001)
    require(len(raw) <= 4_000_000)
    origin = native.verify(env, json.loads(raw), fetch)
    scope = manifest.collect(root, origin['sha'], origin['tree'])
    require(scope['project'] == apply.PROJECT)
    return {**scope, 'source_run_id': origin['source_run_id'], 'source_attempt': origin['source_attempt']}


def execute(scope, recheck, *, backend=apply, token, root=ROOT):
    require(recheck() == scope)
    require(isinstance(token, str) and token.startswith('sbp_fc') and not any(ch.isspace() for ch in token))
    pre = backend.pre
    files, versions = pre.local_migrations(root)
    require(versions == scope['prefix_versions'] + scope['suffix_versions'])
    backend.schema_tier(versions)
    pre.check_metadata(pre.project_metadata(token))
    require(backend.management(token, '/database/query', 201,
            {'query': 'select 1 as ready', 'read_only': True}) == [{'ready':1}])
    key = backend.default_publishable_key(backend.management(token, '/api-keys?reveal=false', 200))
    def after(workdir, env, pending, names):
        require(recheck() == scope)
        require(pending == scope['suffix_versions'] or pending == [])
        # Empty is valid only after pre.history_pending sees the full exact lineage;
        # existing post-readback independently verifies full history/schema/readiness.
        backend.apply_after_verified(token, versions, pending, workdir, env, pending, names, key)
    pre.dry_run(token, files, versions, after)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--proof', action='store_true')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if args.self_test:
        self_test(); return
    try:
        scope = proof()
        if args.proof:
            print(json.dumps({'kind':'approved-manifest-scope-no-provider', **scope},sort_keys=True)); return
        execute(scope, proof, token=os.environ.get('SUPABASE_ACCESS_TOKEN',''))
        print(json.dumps({'kind':'native-migration-readback-complete', **scope},sort_keys=True))
    except Exception:
        print('Native migration gate failed or outcome uncertain; stop, do not retry blindly.')
        raise SystemExit(1)


def self_test():
    from copy import deepcopy
    from tempfile import TemporaryDirectory
    sha="a"*40
    env={"GITHUB_WORKFLOW_REF":manifest.REPO+"/"+AUTO_PATH+"@refs/heads/main",
         "GITHUB_WORKFLOW_SHA":sha,"GITHUB_SHA":sha,"GITHUB_RUN_ID":"20","GITHUB_RUN_ATTEMPT":"1"}
    run={"workflow_id":2,"path":AUTO_PATH,"id":20,"run_attempt":1,"event":"workflow_run",
         "head_branch":"main","head_sha":sha,"repository":{"full_name":manifest.REPO},
         "head_repository":{"full_name":manifest.REPO},"status":"in_progress"}
    def fetch(path):
        if path=="/actions/workflows/supabase-demo-auto-apply.yml":
            return {"path":AUTO_PATH,"state":"active","id":2}
        if path=="/actions/runs/20":return deepcopy(run)
        raise ValueError("Unexpected endpoint")
    own_workflow(env,fetch,ROOT)
    def reject(call):
        try:call()
        except (ValueError,KeyError,FileNotFoundError):return
        raise AssertionError("Untrusted workflow accepted")
    for key,bad in (("GITHUB_WORKFLOW_REF","other"),("GITHUB_WORKFLOW_SHA","b"*40),
                    ("GITHUB_RUN_ID","abc"),("GITHUB_RUN_ATTEMPT","2")):
        reject(lambda:own_workflow({**env,key:bad},fetch,ROOT))
    for key,bad in (("path","other"),("workflow_id",3),("id",21),("run_attempt",2),
                    ("status","completed"),("head_sha","b"*40),("event","push")):
        reject(lambda:own_workflow(env,lambda p:{**run,key:bad} if p=="/actions/runs/20" else fetch(p),ROOT))
    with TemporaryDirectory() as temp:
        root=Path(temp)
        f=root/AUTO_PATH;f.parent.mkdir(parents=True);f.write_text("tampered")
        reject(lambda:own_workflow(env,fetch,root))
    print("Own workflow identity positive and twelve denials passed.")
    from types import SimpleNamespace
    scope = {'prefix_versions':['1'], 'suffix_versions':['2'], 'project':apply.PROJECT}
    cases = 0
    def run(pending, *, stale=False, partial=False, token='sbp_fc_fake'):
        calls = []
        state = {'reads':0}
        def recheck():
            state['reads'] += 1
            if stale and state['reads'] > 1:
                return {**scope, 'project':'other'}
            return scope
        def dry(_token, files, versions, cb):
            calls.append('dry')
            cb(None, None, pending, ['x'] if pending else [])
        def after(_token, versions, expected, workdir, env, actual, names, key):
            require(expected == actual)
            calls.append('write' if pending else 'verify-only')
        pre = SimpleNamespace(local_migrations=lambda root:([], ['1','2'] if not partial else ['1','3']),
                              check_metadata=lambda _:None, project_metadata=lambda _:'meta', dry_run=dry)
        be = SimpleNamespace(pre=pre, schema_tier=lambda _:None,
                             management=lambda t,p,s,*a: [{'ready':1}] if p=='/database/query' else [],
                             default_publishable_key=lambda _:'fake-public-key', apply_after_verified=after)
        try:
            execute(scope,recheck,backend=be,token=token)
            return True,calls
        except ValueError:
            return False,calls
    assert run(['2']) == (True,['dry','write'])
    assert run([]) == (True,['dry','verify-only'])
    for args,kwargs in [((['1','2'],),{}), ((['3'],),{}), ((['2'],),{'stale':True}),
                        ((['2'],),{'partial':True}), ((['2'],),{'token':'full-account'}),
                        ((['2'],),{'token':'sbp_fc bad'})]:
        passed,calls=run(*args,**kwargs)
        assert not passed and not any(x in calls for x in ('write','verify-only'))
        cases += 1
    print(f'Native migration wrapper fixture: two permitted routes + {cases} denied; no provider.')


if __name__ == '__main__':
    main()
