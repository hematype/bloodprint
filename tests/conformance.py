"""Exercise the native stdin boundaries for v3 (identify + bench)."""

import json
import re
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


def test_v3_identify_and_bench():
    report = run_cmd("identify", example("identify-agent"))
    assert report["version"] == 3
    assert report["engine"] == "bloodprint-oss-v3"
    assert re.fullmatch(r"evt_[0-9a-hjkmnp-tv-z]{24}", report["event_id"])
    assert re.fullmatch(r"dev_[0-9a-hjkmnp-tv-z]{24}", report["device"]["device_id"])
    assert report["device"]["persistence"] == "edge_only"
    assert report["actor"]["kind"] == "ai_agent"
    assert report["actor"]["name"] == "ChatGPT Agent"
    assert report["actor"]["verification"] == "verified"
    assert "environment" in report and "network" in report
    assert "runtime" not in report
    assert "decision" not in report

    for invalid in (b"", b"{}", b"canary\xff", b" " * 65537):
        run_cmd("identify", invalid, 2)

    bench = run_cmd("bench")
    assert bench["iterations"] == 1000 and bench["status"] == "ok", bench


if __name__ == "__main__":
    test_v3_identify_and_bench()
    print("v3 CLI conformance suite passed")
