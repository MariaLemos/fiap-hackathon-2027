#!/usr/bin/env python3
"""Proof-only check of successful sanitized Maestro JUnit files."""
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

EXPECTED = {
    "a": {"foundation", "b04-revoked", "b06-task-definition", "b05-issue", "b05-accept"},
    "b": {"b07-routine", "b08-guided", "b09-choices", "b10-completion"},
}

def verify(shard, reports):
    expected = EXPECTED[shard]
    if set(reports) != expected or len(reports) != len(expected):
        raise ValueError("Missing, extra or duplicate shard report")
    for flow, raw in reports.items():
        tree = ET.fromstring(raw)
        suites = list(tree.iter("testsuite"))
        if tree.tag != "testsuites" or len(suites) != 1:
            raise ValueError("Unexpected JUnit suite")
        suite = suites[0]
        cases = suite.findall("testcase")
        if (suite.get("name") != flow or suite.get("tests") != "1"
                or suite.get("failures") != "0" or suite.get("errors", "0") != "0"
                or suite.get("skipped", "0") != "0" or len(cases) != 1
                or any(cases[0].find(tag) is not None for tag in ("failure", "error", "skipped"))):
            raise ValueError("Maestro report did not prove exactly one successful journey")

def self_test():
    for shard, expected in EXPECTED.items():
        good = {name: '<testsuites><testsuite name="%s" tests="1" failures="0"><testcase/></testsuite></testsuites>' % name for name in expected}
        verify(shard, good)
        one = sorted(expected)[0]
        for bad in ({k:v for k,v in good.items() if k != one},
                    {**good, "extra": good[one]},
                    {**good, one:good[one].replace('failures="0"', 'failures="1"')},
                    {**good, one:good[one].replace('<testcase/>', '<testcase><skipped/></testcase>')},
                    {**good, one:good[one].replace('tests="1"', 'tests="0"')},
                    {**good, one:good[one].replace('name="'+one+'"', 'name="wrong"')}):
            try:
                verify(shard, bad)
            except ValueError:
                pass
            else:
                raise AssertionError("Invalid shard accepted")
    assert EXPECTED["a"].isdisjoint(EXPECTED["b"])
    assert len(EXPECTED["a"] | EXPECTED["b"]) == 9

def main():
    if sys.argv[1:] == ["--self-test"]:
        self_test()
        print("Android shard report self-tests passed.")
        return
    if len(sys.argv) != 3 or sys.argv[1] not in EXPECTED:
        raise ValueError("Expected exact shard and evidence directory")
    root = Path(sys.argv[2])
    files = list(root.glob("*.report.xml"))
    if any(not f.is_file() or f.is_symlink() or f.stat().st_size > 100000 for f in files):
        raise ValueError("Invalid report file")
    verify(sys.argv[1], {f.name.removesuffix(".report.xml"): f.read_bytes() for f in files})
    print("Exact successful shard reports verified.")

if __name__ == "__main__":
    main()
