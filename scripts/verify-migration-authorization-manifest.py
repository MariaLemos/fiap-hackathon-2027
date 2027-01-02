#!/usr/bin/env python3
"""Exact manifest scope; not a proof of human authorization or remote history."""
import hashlib
import json
from pathlib import Path
import re
import subprocess

REPO = 'MariaLemos/fiap-hackathon-2027'
PROJECT = 'zoaxysnhxpksiwcyrpco'
PATH = '.github/migration-authorization.json'
HEX = re.compile(r'[0-9a-f]{40}\Z')
HEX256 = re.compile(r'[0-9a-f]{64}\Z')
MIGRATION = re.compile(r'([0-9]{14})_[A-Za-z0-9_-]+\.sql\Z')
REF = re.compile(r'approval-[0-9a-f]{64}\Z')
SAFE_PATH = re.compile(r'[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_.-]+)*\Z')


def need(value):
    if not value:
        raise ValueError('migration authorization manifest mismatch')


def fields(value, expected):
    need(type(value) is dict and set(value) == set(expected.split()))


def stringmatch(value, pattern):
    need(type(value) is str and pattern.fullmatch(value) is not None)
    return value


def path_ok(path):
    stringmatch(path, SAFE_PATH)
    need(not any(p in ('.', '..') for p in path.split('/')))
    return path


def pairs(items):
    result = {}
    for key, value in items:
        need(key not in result)
        result[key] = value
    return result


def parse_manifest(raw):
    need(type(raw) is bytes and 0 < len(raw) <= 262144)
    return json.loads(raw.decode('utf-8'), object_pairs_hook=pairs,
                      parse_constant=lambda _: need(False))


def validate(manifest, *, parent, migrations, delta):
    fields(manifest, 'schema repo project activation_parent migration_approval_ref workflow_approval_ref expected_prefix approved_suffix candidate_delta')
    need(type(manifest['schema']) is int and manifest['schema'] == 1)
    need(manifest['repo'] == REPO and manifest['project'] == PROJECT)
    need(stringmatch(manifest['activation_parent'], HEX) == stringmatch(parent, HEX))
    for k in ('migration_approval_ref', 'workflow_approval_ref'):
        stringmatch(manifest[k], REF)
    prefix, suffix = manifest['expected_prefix'], manifest['approved_suffix']
    need(type(prefix) is list and type(suffix) is list and bool(suffix))
    need(1 <= len(prefix) + len(suffix) <= 100)
    names, versions, expected = [], [], {}
    for entry in prefix + suffix:
        fields(entry, 'name blob sha256')
        name = stringmatch(entry['name'], MIGRATION)
        version = MIGRATION.fullmatch(name).group(1)
        need(name not in expected and version not in versions)
        expected[name] = (stringmatch(entry['blob'], HEX), stringmatch(entry['sha256'], HEX256))
        names.append(name)
        versions.append(version)
    need(versions == sorted(versions))
    need(expected == migrations)
    changed = manifest['candidate_delta']
    need(type(changed) is list and 0 < len(changed) <= 200)
    changes = {}
    for item in changed:
        fields(item, 'path mode blob')
        path = path_ok(item['path'])
        need(path != PATH and path not in changes)
        need(item['mode'] in ('100644', '100755'))
        changes[path] = (item['mode'], stringmatch(item['blob'], HEX))
    need(list(changes) == sorted(changes) and changes == delta)
    return {'project': PROJECT, 'prefix_versions': versions[:len(prefix)],
            'suffix_versions': versions[len(prefix):], 'manifest_sha256': hashlib.sha256(
                json.dumps(manifest, sort_keys=True, separators=(',', ':')).encode()).hexdigest()}


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], timeout=20)


def tree(root, commit, *paths):
    rows = git(root, 'ls-tree', '-r', '-z', commit, '--', *paths).split(b'\0')
    out = {}
    for row in filter(None, rows):
        meta, raw = row.split(b'\t', 1)
        mode, kind, blob = meta.decode('ascii').split(' ')
        path = path_ok(raw.decode('utf-8'))
        need(kind == 'blob' and mode in ('100644', '100755') and path not in out)
        out[path] = (mode, stringmatch(blob, HEX))
    return out


def collect(root, commit, expected_tree):
    stringmatch(commit, HEX); stringmatch(expected_tree, HEX)
    need(git(root, 'rev-parse', 'HEAD').decode().strip() == commit)
    need(git(root, 'rev-parse', commit + '^{tree}').decode().strip() == expected_tree)
    lineage = git(root, 'rev-list', '--parents', '-n1', commit).decode().split()
    need(len(lineage) == 2 and lineage[0] == commit)
    parent = stringmatch(lineage[1], HEX)
    manifest_entry = tree(root, commit, PATH)
    need(set(manifest_entry) == {PATH} and manifest_entry[PATH][0] == '100644')
    raw = git(root, 'show', commit + ':' + PATH)
    manifest = parse_manifest(raw)
    paths = git(root, 'diff-tree', '--no-commit-id', '--name-only', '-r', '-z', '--no-renames', parent, commit).split(b'\0')
    changed = [path_ok(p.decode('utf-8')) for p in paths if p]
    need(len(changed) == len(set(changed)) and PATH in changed)
    delta = tree(root, commit, *changed)
    need(set(delta) == set(changed))  # reject file deletions, symlinks, submodules
    delta.pop(PATH)
    entries = tree(root, commit, 'supabase/migrations')
    migrations = {}
    migration_dir = 'supabase/migrations/'
    for path, (mode, blob) in entries.items():
        need(path.startswith(migration_dir) and mode == '100644')
        name = stringmatch(path[len(migration_dir):], MIGRATION)
        need(name not in migrations)
        content = git(root, 'show', commit + ':' + path)
        actual = hashlib.sha256(content).hexdigest()
        # prevent working-tree modification after checkout from altering apply input
        disk = root / path
        need(disk.is_file() and not disk.is_symlink() and hashlib.sha256(disk.read_bytes()).hexdigest() == actual)
        migrations[name] = (blob, actual)
    result = validate(manifest, parent=parent, migrations=migrations, delta=delta)
    result.update({'activation_sha': commit, 'activation_tree': expected_tree})
    return result


def self_test():
    from copy import deepcopy
    a, b, c = 'a'*40, 'b'*40, 'c'*40
    x, y = 'a'*64, 'b'*64
    p, s = '20261228215000_rewards.sql', '20261228220000_school.sql'
    d = {'scripts/auto-apply-supabase-demo.py': ('100644', c)}
    m = {p: (a, x), s: (b, y)}
    good = {'schema': 1, 'repo': REPO, 'project': PROJECT, 'activation_parent': a,
            'migration_approval_ref': 'approval-'+'1'*64, 'workflow_approval_ref': 'approval-'+'2'*64,
            'expected_prefix': [{'name': p, 'blob': a, 'sha256': x}],
            'approved_suffix': [{'name': s, 'blob': b, 'sha256': y}],
            'candidate_delta': [{'path': next(iter(d)), 'mode': '100644', 'blob': c}]}
    assert validate(good, parent=a, migrations=m, delta=d)['suffix_versions'] == ['20261228220000']
    cases = 0
    def reject(change=None, *, parent=a, migrations=m, delta=d):
        nonlocal cases
        obj = deepcopy(good)
        if change: change(obj)
        try:
            validate(obj, parent=parent, migrations=migrations, delta=delta)
        except (ValueError, KeyError, TypeError):
            cases += 1
            return
        raise AssertionError('unsafe manifest accepted')
    for key, value in [('schema', True), ('schema', 2), ('repo', 'other/repo'), ('project', 'other'),
                       ('activation_parent', c), ('migration_approval_ref', ''), ('workflow_approval_ref', 'bad'),
                       ('approved_suffix', []), ('candidate_delta', []), ('unknown', 'x')]:
        reject(lambda z,k=key,v=value: z.update({k:v}))
    reject(parent=b)
    reject(migrations={p:(a,x)})
    reject(migrations={**m, '20261228221000_extra.sql': (a,x)})
    reject(migrations={p:(a,x),s:(c,y)})
    reject(migrations={p:(a,x),s:(b,x)})
    reject(delta={})
    reject(delta={**d, 'other.py': ('100644',a)})
    reject(delta={next(iter(d)): ('100755',c)})
    reject(lambda z:z['approved_suffix'].append(z['approved_suffix'][0]))
    reject(lambda z:z['approved_suffix'][0].update(name='../../outside.sql'))
    reject(lambda z:z['approved_suffix'][0].update(blob='B'*40))
    reject(lambda z:z['approved_suffix'][0].update(sha256='x'))
    reject(lambda z:z['approved_suffix'][0].update(name='20261228215000_other.sql'))
    reject(lambda z:z['candidate_delta'][0].update(path='scripts/../wrong.py'))
    reject(lambda z:z['candidate_delta'][0].update(path=PATH))
    reject(lambda z:z['candidate_delta'].append(z['candidate_delta'][0]))
    reject(lambda z:z['candidate_delta'][0].update(blob=a))
    for bad in (b'{"schema":1,"schema":2}', b'{"schema":NaN}'):
        try: parse_manifest(bad)
        except ValueError: cases += 1
        else: raise AssertionError('ambiguous JSON accepted')
    print(f'Migration manifest fixture: positive + {cases} negative cases; no provider.')


if __name__ == '__main__':
    import argparse
    cli = argparse.ArgumentParser()
    cli.add_argument('--self-test', action='store_true')
    cli.add_argument('--sha')
    cli.add_argument('--tree')
    args = cli.parse_args()
    if args.self_test:
        self_test()
    else:
        try:
            result = collect(Path(__file__).resolve().parents[1], args.sha, args.tree)
            print(json.dumps({'kind':'manifest-scope-only-no-provider-no-effect', **result},sort_keys=True))
        except Exception:
            print('Migration manifest gate rejected; no provider accessed.')
            raise SystemExit(1)
