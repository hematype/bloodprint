"""Exercise the native stdin boundaries for v2 (identify + bench)."""

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run_cmd(cmd, data=b"", expected_status=0):
    result = subprocess.run(
        [ROOT / "build/bloodprint", cmd], input=data, capture_output=True, timeout=5
    )
    assert result.returncode == expected_status, result
    if expected_status:
        assert not result.stdout and result.stderr and b"canary" not in result.stderr, result
        return None
    assert result.stdout.count(b"\n") == 1 and not result.stderr, result
    return json.loads(result.stdout)


def example(name):
    return (ROOT / "fixtures" / (name + ".json")).read_bytes()


def test_v2_identify_and_bench():
    report = run_cmd("identify", example("identify-agent"))
    assert report["version"] == 2
    assert report["engine"] == "bloodprint-oss-v2"
    assert report["actor"]["kind"] == "ai_agent"
    assert report["actor"]["name"] == "ChatGPT Agent"
    assert report["actor"]["identity_assurance"] == "verified"
    assert "decision" not in report

    for invalid in (b"", b"{}", b"canary\xff", b" " * 65537):
        run_cmd("identify", invalid, 2)

    bench = run_cmd("bench")
    assert bench["iterations"] == 1000 and bench["status"] == "ok", bench


if __name__ == "__main__":
    test_v2_identify_and_bench()
    print("v2 CLI conformance suite passed")
