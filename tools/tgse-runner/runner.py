"""Local, explicitly configured TGSE paired Python execution. No hosted executor."""
import argparse
from datetime import datetime, timezone
import fcntl
import hashlib
import json
import os
from pathlib import Path
from typing import Callable
import re
import selectors
import stat
import subprocess
import tarfile
import tempfile
import time
import uuid

HERE = Path(__file__).resolve().parent
SHA = re.compile(r"[a-f0-9]{40}")
IMAGE = re.compile(r"[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}")
LIMIT = 1_500_000
MAX_ARCHIVE = 64 * 1024 * 1024
MAX_FILES = 7000
RUN_ID = re.compile(r"tgse-[a-f0-9]{32}")

class Hold(RuntimeError):
    pass

def digest(data):
    return hashlib.sha256(data).hexdigest()

def load_json(path, max_bytes=200_000):
    with Path(path).open("rb") as file:
        raw = file.read(max_bytes + 1)
    if len(raw) > max_bytes:
        raise Hold("JSON exceeds approved local size")
    return json.loads(raw)

def write_json(path, data):
    temp = path.with_name("." + path.name + "." + uuid.uuid4().hex)
    fd = os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as file:
        file.write(json.dumps(data, indent=2) + "\n")
        file.flush()
        os.fsync(file.fileno())
    os.replace(temp, path)
    directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)

def command(args, timeout=20, cwd=None):
    # Do not inherit Docker/Git credential or endpoint overrides.
    env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "LANG": "C.UTF-8",
           "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
           "GIT_TERMINAL_PROMPT": "0", "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1"}
    return subprocess.run(args, cwd=cwd, env=env, check=True, capture_output=True,
                          text=True, timeout=timeout).stdout.strip()

def existing_absolute(value, directory=False):
    if not isinstance(value, str) or not Path(value).is_absolute():
        raise Hold("All operator paths must be absolute")
    p = Path(value).resolve(strict=True)
    if not (p.is_dir() if directory else p.is_file()):
        raise Hold("Invalid operator path")
    return p

def config(path):
    manifest_bytes = Path(path).read_bytes()
    if len(manifest_bytes) > 200_000:
        raise Hold("Manifest too large")
    raw = json.loads(manifest_bytes)
    if not isinstance(raw, dict) or set(raw) != {"repository", "packet", "image", "witnesses", "output", "docker_socket", "timeout_seconds"}:
        raise Hold("Unexpected manifest fields; use documented schema")
    repo = existing_absolute(raw["repository"], True)
    packet_path = existing_absolute(raw["packet"])
    output = existing_absolute(raw["output"], True)
    if output == repo or repo in output.parents or output == Path.home():
        raise Hold("Output must be a dedicated directory outside the source repository")
    if not isinstance(raw["image"], str) or not IMAGE.fullmatch(raw["image"]):
        raise Hold("Explicit digest-pinned local Python image required")
    socket = Path(raw["docker_socket"])
    if not socket.is_absolute():
        raise Hold("Absolute local Unix Docker socket path required")
    if type(raw["timeout_seconds"]) != int or not 1 <= raw["timeout_seconds"] <= 60:
        raise Hold("Timeout must be 1–60 seconds per container")
    packet_bytes = packet_path.read_bytes()
    if len(packet_bytes) > 200_000:
        raise Hold("Packet too large")
    packet = json.loads(packet_bytes)
    if packet.get("schema") != "1devteam.tgse.workbench.v1":
        raise Hold("Use existing TGSE workbench packet schema")
    c = packet["charter"]
    if not isinstance(c, dict):
        raise Hold("Invalid charter")
    if not all(isinstance(c.get(k), str) and c[k].strip() and len(c[k]) <= 2000
               for k in ("project", "baseline", "candidate", "objective", "constraints", "structure")):
        raise Hold("Complete charter before running")
    for side in ("baseline", "candidate"):
        if not SHA.fullmatch(c[side]):
            raise Hold("Full pinned SHA-1 git commit required")
    if c["baseline"] == c["candidate"]:
        raise Hold("Distinct baseline and candidate required")
    scenarios = c["scenarios"]
    if not isinstance(scenarios, list) or not 2 <= len(scenarios) <= 8:
        raise Hold("Define 2–8 scenarios")
    if not all(isinstance(s, dict) and type(s.get("id")) == int and 1 <= s["id"] <= 1000000
               and s.get("kind") in ("positive", "failure")
               and all(isinstance(s.get(k), str) and s[k].strip() and len(s[k]) <= 2000
                       for k in ("name", "expected")) for s in scenarios):
        raise Hold("Invalid scenario")
    ids = {s["id"] for s in scenarios}
    if len(ids) != len(scenarios) or {s["kind"] for s in scenarios} != {"positive", "failure"}:
        raise Hold("Unique IDs and both positive and failure controls required")
    if not isinstance(raw["witnesses"], dict) or set(raw["witnesses"]) != {str(i) for i in ids}:
        raise Hold("Provide one common independent witness script per scenario")
    residuals = c.get("residuals", "")
    if not isinstance(residuals, str) or len(residuals) > 2000:
        raise Hold("Invalid charter residuals")
    # Only the public workbench schema is carried into browser/MCP evidence.
    fields = ("project", "baseline", "candidate", "objective", "constraints", "structure")
    c = {k: c[k] for k in fields}
    c["residuals"] = residuals
    c["scenarios"] = [
        {**{k: s[k] for k in ("id", "kind", "name", "expected")},
         "baseline": "unrun", "candidate": "unrun", "baselineEvidence": "", "candidateEvidence": ""}
        for s in scenarios
    ]
    packet = {"schema": packet["schema"], "charter": c}
    witnesses = {}
    for k, v in raw["witnesses"].items():
        p = existing_absolute(v)
        if repo in p.parents or p.stat().st_size > 64_000 or p.suffix != ".py":
            raise Hold("Witness must be a small Python script outside target repository")
        data = p.read_bytes()
        if len(data) > 64_000:
            raise Hold("Witness too large")
        witnesses[int(k)] = data
    binding = digest(json.dumps({"manifest_sha256": digest(manifest_bytes),
                                "packet_sha256": digest(packet_bytes),
                                "witness_sha256": {str(k): digest(v) for k, v in witnesses.items()}},
                               sort_keys=True).encode())
    return raw, repo, output, packet, witnesses, binding

def export_commit(repo, revision, target):
    if command(["git", "rev-parse", "--verify", revision + "^{commit}"], cwd=repo) != revision:
        raise Hold("Revision not exact local commit")
    tree = command(["git", "rev-parse", revision + "^{tree}"], cwd=repo)
    target.mkdir()
    # A fresh archive, not checkout/working tree or .git. Limit before extraction.
    archive = target.parent / (target.name + ".tar")
    with archive.open("wb") as out:
        proc = subprocess.Popen(["git", "-C", str(repo), "-c", "core.hooksPath=/dev/null",
                                 "archive", "--format=tar", revision],
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                env={"PATH": os.environ["PATH"], "HOME": os.environ["HOME"],
                                     "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
                                     "GIT_NO_REPLACE_OBJECTS": "1", "GIT_NO_LAZY_FETCH": "1"})
        try:
            # local git archive only; cap disk writes and time.
            start = time.monotonic()
            with selectors.DefaultSelector() as sel:
                sel.register(proc.stdout, selectors.EVENT_READ)
                total = 0
                while True:
                    if time.monotonic() - start > 30:
                        raise Hold("Git archive timed out")
                    if not sel.select(timeout=.5):
                        continue
                    chunk = os.read(proc.stdout.fileno(), 65536)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > MAX_ARCHIVE:
                        raise Hold("Git archive exceeds 64 MiB")
                    out.write(chunk)
            if proc.wait(timeout=5):
                raise Hold("Git archive failed")
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
            proc.stdout.close()
    with tarfile.open(archive) as tar:
        members = tar.getmembers()
        if len(members) > MAX_FILES or sum(m.size for m in members) > MAX_ARCHIVE:
            raise Hold("Archive exceeds file/byte limit")
        if any(not (m.isfile() or m.isdir()) for m in members):
            raise Hold("Symbolic links and special archive entries unsupported")
        tar.extractall(target, filter="data")
    # Docker unprivileged user can read source; no write bind or host credentials.
    target.chmod(0o755)
    for p in target.rglob("*"):
        p.chmod(0o755 if p.is_dir() or p.stat().st_mode & 0o111 else 0o644)
    return {"commit": revision, "tree": tree, "archive_sha256": digest(archive.read_bytes())}

def docker_prefix(raw):
    return ["docker", "--host", "unix://" + str(Path(raw["docker_socket"]).resolve())]

def valid_shadow(trace: object) -> bool:
    """Validate the observer structure before accepting paired receipts."""
    if not isinstance(trace, dict) or trace.get("schema") != "1devteam.shadow.python-segments.v1":
        return False
    counts, segments, lines = (trace.get(key) for key in ("counts", "segments", "lines"))
    if (not isinstance(counts, dict) or not isinstance(segments, list) or not isinstance(lines, list)
            or not 1 <= len(segments) <= 1600 or len(lines) > 4000
            or any(type(counts.get(key)) is not int or counts[key] != 0
                   for key in ("dropped", "unmatched", "remaining_active", "line_dropped"))
            or any(type(counts.get(key)) is not int or counts[key] != len(segments)
                   for key in ("starts", "completed"))):
        return False

    def location(row: object) -> bool:
        return (isinstance(row, dict)
                and all(isinstance(row.get(key), str) and 0 < len(row[key]) <= 400
                        for key in ("owner", "operation"))
                and type(row.get("line")) is int and 1 <= row["line"] <= 10_000_000)

    return (all(location(row) and type(row.get("segment")) is int for row in segments)
            and {row["segment"] for row in segments} == set(range(1, len(segments) + 1))
            and all(location(row) and row.get("event") in ("line", "exception")
                    and isinstance(row.get("statement_sha256"), str)
                    and re.fullmatch(r"[a-f0-9]{64}", row["statement_sha256"]) for row in lines))


def run_container(raw, source, witness, probe, side_dir, name: str, cancelled: Callable[[], bool]):
    side_dir.mkdir(mode=0o700)
    docker = docker_prefix(raw)
    mounts = []
    for host, dest in ((source, "/source"), (witness, "/witness/check.py"), (probe, "/probe.py")):
        if "," in str(host) or "\n" in str(host):
            raise Hold("Unsupported mount path")
        mounts += ["--mount", f"type=bind,src={host},dst={dest},readonly"]
    args = docker + ["create", "--name", name, "--pull", "never",
                     "--network", "none", "--read-only", "--user", "65534:65534",
                     "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                     "--pids-limit", "64", "--memory", "512m", "--memory-swap", "512m",
                     "--cpus", "1", "--ulimit", "nofile=256:256", "--ipc", "private",
                     "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=32m",
                     "--log-driver", "none", "--workdir", "/source",
                     "--env", "HOME=/tmp",
                     *mounts, "--entrypoint", "python", raw["image"], "-I", "-B", "/probe.py"]
    started = time.monotonic()
    streams = {"stdout": bytearray(), "stderr": bytearray()}
    reason = None
    env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "LANG": "C.UTF-8",
           "DOCKER_CONFIG": str(side_dir / "empty-docker-config")}
    try:
        ident = command(args, timeout=20)
        if not re.fullmatch(r"[a-f0-9]{64}", ident):
            raise Hold("Expected concrete container identity")
    except BaseException:
        try:
            command(docker + ["rm", "-f", name], timeout=10)
        except (subprocess.SubprocessError, FileNotFoundError):
            pass
        raise
    proc = None
    try:
        proc = subprocess.Popen(docker + ["start", "--attach", ident], stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env)
        with selectors.DefaultSelector() as sel:
            sel.register(proc.stdout, selectors.EVENT_READ, "stdout")
            sel.register(proc.stderr, selectors.EVENT_READ, "stderr")
            while sel.get_map():
                if cancelled():
                    reason = "cancelled"
                    break
                if time.monotonic() - started > raw["timeout_seconds"]:
                    reason = "timeout"
                    break
                for key, _ in sel.select(timeout=.2):
                    chunk = os.read(key.fileobj.fileno(), 65536)
                    if not chunk:
                        sel.unregister(key.fileobj)
                        continue
                    remaining = LIMIT - sum(map(len, streams.values()))
                    streams[key.data].extend(chunk[:max(0, remaining)])
                    if len(chunk) > remaining:
                        reason = "output_limit"
                        break
                if reason:
                    break
        if not reason:
            try:
                proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                reason = "timeout"
    finally:
        if proc is not None:
            if proc.poll() is None:
                proc.kill()
                proc.wait()
            proc.stdout.close()
            proc.stderr.close()
        # Cleanup failure is a loud hold and identifies ONLY the disposable container.
        try:
            command(docker + ["rm", "-f", ident], timeout=10)
        except (subprocess.SubprocessError, FileNotFoundError) as exc:
            raise Hold(f"Container cleanup failed: {name} ({ident})") from exc
    code = proc.returncode
    stderr = bytes(streams["stderr"])
    trace = None
    # Metadata is in-process and NOT an independent attestation against hostile code.
    markers = [line[len(b"TGSE_SHADOW:"):] for line in stderr.splitlines() if line.startswith(b"TGSE_SHADOW:")]
    if len(markers) == 1:
        try:
            candidate = json.loads(markers[0])
            if candidate.get("schema") == "1devteam.shadow.python-segments.v1" and isinstance(candidate.get("segments"), list):
                trace = candidate
        except (ValueError, AttributeError):
            pass
    for stream, data in streams.items():
        (side_dir / (stream + ".log")).write_bytes(data)
    if trace:
        write_json(side_dir / "shadow.json", trace)
    complete = valid_shadow(trace)
    if not reason and trace and trace.get("missing_dependency") is True and code != 0:
        reason = "missing_python_dependency"
    # Container/runtime failures and incomplete traces are holds, not assertions.
    outcome = "unrun" if reason or code in (125, 126, 127, 137) or not complete else ("pass" if code == 0 else "fail")
    result = {"outcome": outcome, "exit_code": code, "hold": reason or (None if outcome != "unrun" else "runtime_or_shadow_incomplete"),
              "elapsed_seconds": round(time.monotonic() - started, 3),
              "stdout_sha256": digest(streams["stdout"]), "stderr_sha256": digest(streams["stderr"]),
              "shadow_complete": complete, "shadow_segments": len(trace["segments"]) if trace else 0}
    write_json(side_dir / "receipt.json", result)
    return result

def manifest_info(path, approved_binding: str | None = None) -> dict:
    """Describe the authorized packet and resolve the actual local Git trees."""
    raw, repo, _, packet, _, binding = config(path)
    if approved_binding is not None and binding != approved_binding:
        raise Hold("Approved manifest, packet or witness changed; restart server")
    c = packet["charter"]
    trees = {}
    for side in ("baseline", "candidate"):
        if command(["git", "rev-parse", "--verify", c[side] + "^{commit}"], cwd=repo) != c[side]:
            raise Hold("Revision not exact local commit")
        trees[side] = command(["git", "rev-parse", c[side] + "^{tree}"], cwd=repo)
    return {"project": c["project"], "baseline": c["baseline"], "candidate": c["candidate"],
            "trees": trees, "charter": c,
            "scenarios": [{k: s[k] for k in ("id", "name", "kind", "expected")} for s in c["scenarios"]],
            "image": raw["image"], "timeout_seconds": raw["timeout_seconds"],
            "authority": "operator-configured local execution only"}


def run_directory(output: Path, run_id: str) -> Path:
    """Resolve only exact run IDs inside the operator's evidence directory."""
    if not RUN_ID.fullmatch(run_id):
        raise Hold("Invalid run identity")
    out = output / run_id
    if out.is_symlink():
        raise Hold("Run directory must not be a symbolic link")
    return out


def result_for(out: Path, report: dict) -> dict:
    return {"run": report["run"], "state": report["state"], "directory": str(out),
            "report": str(out / "run.json"), "packet": str(out / "packet.json"),
            "results": report["results"],
            "authority": "none; independent review and promotion remain separate"}


def run(path, approved_binding: str | None = None, run_id: str | None = None) -> dict:
    """Execute once per run ID. A stopped lock owner can never replay that ID."""
    raw, repo, output, packet, witnesses, binding = config(path)
    if approved_binding is not None and binding != approved_binding:
        raise Hold("Approved manifest, packet or witness changed; restart server")
    out = run_directory(output, run_id or ("tgse-" + uuid.uuid4().hex))
    # The lock precedes directory creation to avoid interpreting a racing start as a crash.
    lock = os.open(output / ".execution.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        out.mkdir(mode=0o700, exist_ok=True)
        if (out / "run.json").exists():
            report = load_json(out / "run.json", LIMIT)
            if report["operator_binding_sha256"] != binding:
                raise Hold("Run belongs to a different approved scope")
            if report.get("active"):
                cleanup_interrupted(raw, report)
                del report["active"]
                write_json(out / "run.json", report)
            if report["state"] == "running":
                finish(out, report, "held", "interrupted")
            return result_for(out, report)
        # Block new work until an orphan from the same approved scope is reconciled.
        for running in output.glob("tgse-*/run.json"):
            if running.parent == out or not RUN_ID.fullmatch(running.parent.name) or running.parent.is_symlink():
                continue
            previous = load_json(running, LIMIT)
            if previous.get("operator_binding_sha256") != binding or not previous.get("active"):
                continue
            raise Hold(f"Recover interrupted attempt {running.parent.name} before starting another")
        return execute(raw, repo, out, packet, witnesses, binding)
    except BlockingIOError as exc:
        raise Hold("Another local execution owns this evidence directory") from exc
    finally:
        os.close(lock)


def cleanup_interrupted(raw: dict, report: dict) -> None:
    """Remove only the named disposable container recorded before creation."""
    active = report.get("active")
    if not active:
        return
    name = container_name(report["run"], active["scenario"], active["side"])
    docker = docker_prefix(raw)
    existing = command(docker + ["ps", "-aq", "--filter", f"name=^/{name}$"])
    if existing:
        command(docker + ["rm", "-f", name], timeout=10)


def container_name(run_id: str, scenario: int, side: str) -> str:
    if not RUN_ID.fullmatch(run_id) or type(scenario) is not int or not 1 <= scenario <= 1000000 or side not in ("baseline", "candidate"):
        raise Hold("Invalid recorded container scope")
    return f"{run_id}-{scenario}-{side}"


def finish(out: Path, report: dict, state: str, hold: str | None = None) -> None:
    report["state"] = state
    report["completed_at"] = datetime.now(timezone.utc).isoformat()
    if hold:
        report["hold"] = hold
    write_json(out / "run.json", report)


def execute(raw: dict, repo: Path, out: Path, packet: dict, witnesses: dict, binding: str) -> dict:
    probe_bytes = (HERE / "shadow_probe.py").read_bytes()
    run_id = out.name
    c = packet["charter"]
    report = {"schema": "1devteam.tgse.local-run.v1", "run": run_id, "project": c["project"],
              "started_at": datetime.now(timezone.utc).isoformat(), "engine": "unavailable",
              "image": raw["image"], "operator_binding_sha256": binding, "shadow_probe_sha256": digest(probe_bytes),
              "scope": "isolated operator-configured Python witnesses, not hostile-code attestation",
              "authority": "none", "state": "running", "results": []}
    write_json(out / "run.json", report)

    def cancelled() -> bool:
        return (out / "cancel").exists()

    def check_cancelled() -> None:
        if cancelled():
            raise Hold("cancelled")

    # Invalidate ALL imported results before execution; never claim prior passes.
    for s in c["scenarios"]:
        for side in ("baseline", "candidate"):
            s[side] = "unrun"
            s[side + "Evidence"] = ""
    try:
        check_cancelled()
        socket = Path(raw["docker_socket"])
        if not socket.exists() or not stat.S_ISSOCK(socket.stat().st_mode):
            raise Hold("Existing local Unix Docker socket required for execution")
        docker = docker_prefix(raw)
        report["engine"] = command(docker + ["version", "--format", "{{.Server.Version}}"])
        image_id = command(docker + ["image", "inspect", "--format", "{{.Id}}", raw["image"]])
        if not re.fullmatch(r"sha256:[a-f0-9]{64}", image_id):
            raise Hold("Pinned image must already be present locally")
        report["image_id"] = image_id
        with tempfile.TemporaryDirectory(prefix="tgse-run-") as temp:
            root = Path(temp)
            probe = root / "probe.py"
            probe.write_bytes(probe_bytes)
            probe.chmod(0o644)
            sources = {}
            for side in ("baseline", "candidate"):
                check_cancelled()
                sources[side] = export_commit(repo, c[side], root / side)
            report["sources"] = sources
            write_json(out / "run.json", report)
            # Pin each witness's bytes once before the first execution.
            pinned = {}
            for ident, data in witnesses.items():
                dest = root / f"witness-{ident}.py"
                dest.write_bytes(data)
                dest.chmod(0o644)
                pinned[ident] = dest
            for s in c["scenarios"]:
                row = {"id": s["id"], "witness_sha256": digest(pinned[s["id"]].read_bytes())}
                sdir = out / f"scenario-{s['id']}"
                sdir.mkdir(mode=0o700)
                report["results"].append(row)
                for side in ("baseline", "candidate"):
                    check_cancelled()
                    report["active"] = {"scenario": s["id"], "side": side}
                    write_json(out / "run.json", report)
                    res = run_container(raw, root / side, pinned[s["id"]], probe, sdir / side,
                                        container_name(run_id, s["id"], side), cancelled)
                    del report["active"]
                    receipt = sdir / side / "receipt.json"
                    row[side] = res
                    s[side] = res["outcome"]
                    s[side + "Evidence"] = f"local:{run_id}/scenario-{s['id']}/{side}/receipt.json#sha256={digest(receipt.read_bytes())}"
                    write_json(out / "run.json", report)
                if not all(row[side]["shadow_complete"] for side in ("baseline", "candidate")):
                    continue
                # First differing function call in start order, excluding timing/identity.
                def seq(side):
                    file = sdir / side / "shadow.json"
                    if not row[side]["shadow_complete"]:
                        return []
                    return [(x["owner"], x["operation"]) for x in sorted(load_json(file, LIMIT)["segments"], key=lambda y: y["segment"])]
                a, b = seq("baseline"), seq("candidate")
                for i in range(max(len(a), len(b))):
                    x, y = (a[i] if i < len(a) else None), (b[i] if i < len(b) else None)
                    if x != y:
                        row["first_observed_call_difference"] = {"index": i, "baseline": x, "candidate": y}
                        break
                else:
                    row["first_observed_call_difference"] = None
                def lines(side):
                    file = sdir / side / "shadow.json"
                    if not row[side]["shadow_complete"]:
                        return []
                    return load_json(file, 2 * LIMIT).get("lines", [])
                a, b = lines("baseline"), lines("candidate")
                def identity(x):
                    return None if x is None else (x["owner"], x["operation"], x["event"], x["statement_sha256"])
                for i in range(max(len(a), len(b))):
                    x, y = (a[i] if i < len(a) else None), (b[i] if i < len(b) else None)
                    if identity(x) != identity(y):
                        row["first_observed_line_difference"] = {"index": i, "baseline": x, "candidate": y}
                        break
                else:
                    row["first_observed_line_difference"] = None
    except (Exception, KeyboardInterrupt) as exc:
        report["hold_detail"] = str(exc)[:1000]
        hold = ("cancelled" if cancelled() else
                str(exc)[:1000] if isinstance(exc, Hold) else
                "interrupted" if isinstance(exc, KeyboardInterrupt) else type(exc).__name__)
    else:
        hold = ("cancelled" if cancelled() else
                "paired observation incomplete" if any(
                    row[side]["outcome"] == "unrun"
                    for row in report["results"] for side in ("baseline", "candidate")) else None)
    # Publish the final report after the packet is durable.
    write_json(out / "packet.json", {"schema": packet["schema"], "charter": c,
                                     "evidenceStatus": "operator-owned local execution receipts"})
    finish(out, report, "held" if hold else "completed", hold)
    return result_for(out, report)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["inspect", "run"])
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--run-id")
    args = parser.parse_args()
    try:
        result = manifest_info(args.manifest) if args.action == "inspect" else run(args.manifest, run_id=args.run_id)
        print(json.dumps(result, indent=2))
        if result.get("state") == "held":
            raise SystemExit(2)
    except (Hold, OSError, ValueError, TypeError, KeyError, subprocess.SubprocessError) as e:
        parser.exit(2, f"TGSE held: {type(e).__name__}: {e}\n")
if __name__ == "__main__":
    main()
