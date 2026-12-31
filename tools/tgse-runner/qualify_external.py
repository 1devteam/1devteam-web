"""Historical external repository demonstration; same independent witnesses both sides."""
import argparse
import json
import os
from pathlib import Path
import tempfile
import runner

BASELINE = "1a9b8d1f9968eb248bda69f39d373a6330b692ba"
CANDIDATE = "c30678d19e37011890e2374cca04f7789e101793"

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--repository", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp)
        independent = """from itsdangerous import TimestampSigner, SignatureExpired
class Clock(TimestampSigner):
    def __init__(self, timestamp):
        super().__init__('disposable-local-test')
        self.timestamp = timestamp
    def get_timestamp(self):
        return self.timestamp
"""
        (path / "valid.py").write_text(independent + """token = Clock(1000).sign(b'local test')
assert Clock(1001).unsign(token, max_age=10) == b'local test'
""")
        (path / "future.py").write_text(independent + """token = Clock(1000).sign(b'local test')
try:
    Clock(999).unsign(token, max_age=10)
except SignatureExpired:
    pass
else:
    raise AssertionError('future timestamp accepted')
""")
        packet = {"schema": "1devteam.tgse.workbench.v1", "charter": {
            "project": "Pallets ItsDangerous historical comparison", "baseline": BASELINE,
            "candidate": CANDIDATE, "objective": "Reject future timestamps, preserve legitimate signatures",
            "constraints": "Identical independent witnesses, no network or credentials, pinned source trees",
            "structure": "src/itsdangerous/timed.py: TimestampSigner.unsign; public source history",
            "residuals": "Historical focused behavior only, not project security certification",
            "scenarios": [{"id": 1, "kind": "positive", "name": "Valid timestamp", "expected": "Signature accepted"},
                          {"id": 2, "kind": "failure", "name": "Future timestamp", "expected": "SignatureExpired"}]}}
        runner.write_json(path / "packet.json", packet)
        runner.write_json(path / "manifest.json", {
            "repository": str(Path(args.repository).resolve()), "output": str(Path(args.output).resolve()),
            "packet": str(path / "packet.json"), "image": os.environ["TGSE_TEST_IMAGE"],
            "witnesses": {"1": str(path / "valid.py"), "2": str(path / "future.py")},
            "docker_socket": os.environ.get("TGSE_TEST_SOCKET", "/var/run/docker.sock"), "timeout_seconds": 25})
        result = runner.run(path / "manifest.json")
        print(json.dumps(result, indent=2))
        actual = [(r["baseline"]["outcome"], r["candidate"]["outcome"]) for r in result["results"]]
        assert actual == [("pass", "pass"), ("fail", "pass")], actual
        assert all(r[side]["shadow_segments"] > 0 for r in result["results"] for side in ("baseline", "candidate"))
        assert result["results"][1]["first_observed_line_difference"] is not None
        assert result["results"][1]["first_observed_line_difference"]["candidate"]["operation"] == "TimestampSigner.unsign"
        assert result["results"][0]["first_observed_call_difference"] is None

if __name__ == "__main__":
    main()
