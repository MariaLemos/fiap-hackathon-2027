#!/usr/bin/env python3
"""Disposable Android shard proof: select a free local PostgreSQL host port."""
import errno
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tomllib
from urllib.parse import urlsplit

CONFIG = Path("supabase/config.toml")
PORTS = (54322, 25432, 35432)
EXPECTED = {"project_id": "crescedia-local", "api": {"port": 54321}, "db": {"shadow_port": 54320}, "local_smtp": {"port": 54324}, "studio": {"port": 54323}}

def require(ok):
    if not ok:
        raise ValueError("Local DB port guard refused")

def check_local():
    require(not any(os.environ.get(k) for k in ("SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL")))
    require(not any(Path(p).exists() for p in ("supabase/.temp/project-ref", "supabase/.temp/pooler-url")))
    require(CONFIG.is_file() and not CONFIG.is_symlink())

def parse(text):
    doc = tomllib.loads(text)
    require(doc.get("project_id") == EXPECTED["project_id"])
    for section in ("api", "db", "local_smtp", "studio"):
        require(all(doc[section][k] == v for k, v in EXPECTED[section].items()))
    require(type(doc["db"]["port"]) is int and doc["db"]["port"] in PORTS)
    return doc

def available(port):
    # Probe the exact IPv4 wildcard used by Docker. Never stop or alter an
    # unrelated process. A subsequent bind race is still possible; fail safe.
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        try:
            probe.bind(("0.0.0.0", port))
        except OSError as exc:
            if exc.errno == errno.EADDRINUSE:
                return False
            raise
    return True

def choose(probe=available):
    for port in PORTS:
        if probe(port):
            return port
    raise ValueError("All approved local DB ports occupied")

def rewrite(text, port):
    before = parse(text)
    require(before["db"]["port"] == PORTS[0] and port in PORTS)
    # Exactly one port assignment in the db section, leaving other sections
    # and all migration/seed source bytes unchanged.
    block = re.search(r"(?ms)^\[db\]\s*\n(.*?)(?=^\[|\Z)", text)
    require(block is not None)
    body, count = re.subn(r"(?m)^port = 54322$", "port = " + str(port), block[1])
    require(count == 1)
    result = text[:block.start(1)] + body + text[block.end(1):]
    before["db"]["port"] = port
    require(parse(result) == before)
    return result

def verify(text, status):
    port = parse(text)["db"]["port"]
    db = urlsplit(status.get("DB_URL") or status.get("db_url") or "")
    api = status.get("API_URL") or status.get("api_url")
    require(db.scheme == "postgresql" and db.hostname in ("127.0.0.1", "localhost") and db.port == port
            and db.path == "/postgres" and not db.query and not db.fragment)
    require(api in ("http://127.0.0.1:54321", "http://localhost:54321"))
    return port

def self_test():
    fixture = 'project_id = "crescedia-local"\n[api]\nport = 54321\n[db]\nport = 54322\nshadow_port = 54320\n[local_smtp]\nport = 54324\n[studio]\nport = 54323\n'
    def rejects(call):
        try:
            call()
        except (ValueError, KeyError):
            return
        raise AssertionError("Expected local port refusal")
    assert choose(lambda p: True) == 54322
    assert choose(lambda p: p == 25432) == 25432
    assert choose(lambda p: p == 35432) == 35432
    rejects(lambda: choose(lambda p: False))
    assert rewrite(fixture, 54322) == fixture
    selected = rewrite(fixture, 25432)
    assert selected == fixture.replace("port = 54322","port = 25432")
    good = {"DB_URL":"postgresql://fixture:fixture@127.0.0.1:25432/postgres","API_URL":"http://127.0.0.1:54321"}
    assert verify(selected, good) == 25432
    for invalid in ({**good,"DB_URL":good["DB_URL"].replace("25432","54322")},
                    {**good,"DB_URL":good["DB_URL"].replace("127.0.0.1","remote.example")},
                    {**good,"API_URL":"http://127.0.0.1:25432"}, {}):
        rejects(lambda: verify(selected, invalid))
    rejects(lambda: rewrite(fixture, 54321))
    rejects(lambda: rewrite(selected, 35432))
    rejects(lambda: rewrite(fixture.replace("54321","25432"), 25432))
    print("Local DB port selection and readback self-tests passed.")

def main():
    if sys.argv[1:] == ["--self-test"]:
        self_test()
        return
    require(sys.argv[1:] in (["prepare"], ["verify"]))
    check_local()
    original = CONFIG.read_text(encoding="utf-8")
    if sys.argv[1] == "prepare":
        port = choose()
        result = rewrite(original, port)
        if original != result:
            CONFIG.write_text(result, encoding="utf-8")
        print("Selected disposable local DB host port:", port)
    else:
        raw = subprocess.check_output(["supabase", "status", "-o", "json"], stderr=subprocess.DEVNULL, timeout=20)
        port = verify(original, json.loads(raw))
        print("Verified disposable local DB and unchanged API ports:", port, 54321)

if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("Local DB port preparation/readback refused; no retry or foreign process change.", file=sys.stderr)
        sys.exit(1)
