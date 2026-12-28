"""Exercise the native stdin boundary with bounded, public examples."""

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def assess(data, expected_status=0):
    result = subprocess.run(
        [ROOT / "build/bloodprint", "assess"], input=data, capture_output=True, timeout=5
    )
    assert result.returncode == expected_status, result
    if expected_status:
        assert not result.stdout and result.stderr and b"canary" not in result.stderr, result
        return
    assert result.stdout.count(b"\n") == 1 and not result.stderr, result
    return json.loads(result.stdout)


def example(name):
    return (ROOT / "fixtures" / (name + ".json")).read_bytes()


def test_examples():
    for name in ("payment", "login"):
        actual = assess(example(name))
        expected = json.loads(example(name + ".report"))
        assert actual == expected, actual


def test_input_boundary():
    login = example("login")
    assert assess(login.ljust(4096)) == json.loads(example("login.report"))
    for invalid in (login.ljust(4097), b"canary\xff", b"", login + b"{}"):
        assess(invalid, 2)


if __name__ == "__main__":
    test_examples()
    test_input_boundary()
    print("2 CLI conformance tests passed")
