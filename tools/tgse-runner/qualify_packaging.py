"""Qualify a pinned packaging behavior change over the actual local MCP."""
import argparse
import asyncio
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

import runner

BASELINE = "fb82782df51f9a33bf9d2a489361a3784bb739ff"
UPSTREAM = "84833cc16be84bc7f1d9f64e2818afe0dd48aade"
OWNER = "src/packaging/utils.py"
WITNESSES = {
    "1": ("Valid wheel and source distribution", "preserve name, version, build and tags", "positive", """
from packaging.utils import parse_wheel_filename, parse_sdist_filename
from packaging.tags import Tag
from packaging.version import Version
assert parse_wheel_filename("Orchard_Tools-2.7-3beta-py3-none-any.whl") == (
    "orchard-tools", Version("2.7"), (3, "beta"), {Tag("py3", "none", "any")}
)
assert parse_sdist_filename("Orchard_Tools-2.7.zip") == ("orchard-tools", Version("2.7"))
"""),
    "2": ("Empty wheel project name", "raise InvalidWheelFilename", "failure", """
from packaging.utils import InvalidWheelFilename, parse_wheel_filename
try:
    parse_wheel_filename("-2.7-py3-none-any.whl")
except InvalidWheelFilename:
    pass
else:
    raise AssertionError("accepted a wheel with an empty project name")
"""),
    "3": ("Empty source distribution project name", "raise InvalidSdistFilename", "failure", """
from packaging.utils import InvalidSdistFilename, parse_sdist_filename
try:
    parse_sdist_filename("-2.7.tar.gz")
except InvalidSdistFilename:
    pass
else:
    raise AssertionError("accepted a source distribution with an empty project name")
"""),
    "4": ("Independent malformed metadata controls", "reject invalid version and extension", "failure", """
from packaging.utils import (
    InvalidSdistFilename, InvalidWheelFilename, parse_sdist_filename, parse_wheel_filename,
)
for parse, name, expected in (
    (parse_wheel_filename, "orchard-X-py3-none-any.whl", InvalidWheelFilename),
    (parse_sdist_filename, "orchard-2.7.tgz", InvalidSdistFilename),
):
    try:
        parse(name)
    except expected:
        continue
    raise AssertionError("accepted malformed filename " + name)
"""),
}


def git(repo: Path, *arguments: str, input_text: str | None = None, index: Path | None = None) -> str:
    env = {**os.environ, "GIT_INDEX_FILE": str(index)} if index is not None else None
    return subprocess.run(["git", "-C", str(repo), *arguments], check=True, env=env,
                          input=input_text, stdout=subprocess.PIPE, text=True).stdout.rstrip("\n")


def fingerprint(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def reconstruct(repo: Path, output: Path) -> None:
    """Build GRAFT+ facts locally from the pinned source, without a public call."""
    code = """
import {readFileSync} from 'node:fs'
import {reconstructPack} from './src/lib/graft_plus/reconstruct.ts'
const input = JSON.parse(readFileSync(0, 'utf8'))
const pack = reconstructPack(input)
const receipt = pack['graft-plus-receipt.json']
if (receipt?.status !== 'passed' || receipt.subject_sha !== input.origin.sha) {
  throw Error('GRAFT+ did not bind the mapped owner to the requested baseline')
}
process.stdout.write(JSON.stringify(pack))
"""
    root = runner.HERE.parent.parent
    inputs = {"files": [{"path": OWNER, "content": git(repo, "show", f"{BASELINE}:{OWNER}") + "\n"}],
              "origin": {"owner": "pypa", "repo": "packaging", "sha": BASELINE}}
    result = subprocess.run(["node", "--input-type=module", "-e", code], cwd=root, check=True,
                            text=True, input=json.dumps(inputs), stdout=subprocess.PIPE)
    runner.write_json(output / "graft-baseline.json", json.loads(result.stdout))


def correct_owner(repo: Path, index: Path) -> str:
    """Commit two empty-name guards via a disposable index, keeping the checkout untouched."""
    original = git(repo, "show", f"{BASELINE}:{OWNER}") + "\n"
    wheel = 'if "__" in name_part or _wheel_name_regex.match(name_part) is None:'
    sdist = "    if not sep:\n        raise InvalidSdistFilename("
    if original.count(wheel) != 1 or original.count(sdist) != 1:
        raise RuntimeError("The mapped parser guards no longer match the pinned source")
    corrected = original.replace(wheel, 'if not name_part or "__" in name_part or _wheel_name_regex.match(name_part) is None:')
    corrected = corrected.replace(sdist, "    if not sep or not name_part:\n        raise InvalidSdistFilename(")
    blob = git(repo, "hash-object", "-w", "--stdin", input_text=corrected)
    git(repo, "read-tree", BASELINE, index=index)
    git(repo, "update-index", "--cacheinfo", f"100644,{blob},{OWNER}", index=index)
    tree = git(repo, "write-tree", index=index)
    return git(repo, "-c", "user.name=TGSE qualification", "-c", "user.email=witness@example.invalid",
               "commit-tree", tree, "-p", BASELINE, "-m", "Reject empty package names at filename parser boundaries")


async def attempt(manifest: Path, output: Path, label: str) -> dict:
    params = StdioServerParameters(command=sys.executable, args=[str(runner.HERE / "server.py"),
                                                                "--manifest", str(manifest)])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as client:
            await client.initialize()

            async def call(tool: str, arguments: dict) -> dict:
                result = await client.call_tool(tool, arguments)
                if result.isError or result.structuredContent is None:
                    raise RuntimeError(f"{tool}: {result.content}")
                return result.structuredContent

            scope = await call("tgse_local_manifest", {})
            result = await call("tgse_run_pair", {})
            evidence = await call("tgse_local_evidence", {"run_id": result["run"]})
            runner.write_json(output / f"{label}-mcp.json", {"scope": scope, "evidence": evidence})
            report = evidence["report"]
            if report["state"] != "completed":
                raise RuntimeError(f"{label} did not complete: {report.get('hold')}")
            assert report["authority"] == "none"
            for side in ("baseline", "candidate"):
                assert report["sources"][side]["commit"] == scope[side]
                assert report["sources"][side]["tree"] == scope["trees"][side]
            return report


async def qualify(repo: Path, output: Path, work: Path) -> None:
    reconstruct(repo, output)
    witnesses = {}
    scenarios = []
    for ident, (name, expected, kind, source) in WITNESSES.items():
        path = work / f"witness-{ident}.py"
        path.write_text(source, encoding="utf-8")
        witnesses[ident] = str(path)
        scenarios.append({"id": int(ident), "name": name, "expected": expected, "kind": kind})
    witness_digests = {ident: fingerprint(Path(path)) for ident, path in witnesses.items()}
    runner.write_json(output / "witness-sha256.json", witness_digests)
    for ident, path in witnesses.items():
        (output / f"witness-{ident}.py").write_bytes(Path(path).read_bytes())

    baseline_tree = git(repo, "rev-parse", f"{BASELINE}^{{tree}}")
    # Same-tree candidate provides an independently observed failed attempt.
    unchanged = git(repo, "-c", "user.name=TGSE qualification", "-c", "user.email=witness@example.invalid",
                    "commit-tree", baseline_tree, "-p", BASELINE, "-m", "Unchanged experimental control")

    async def pair(candidate: str, label: str) -> dict:
        packet = work / f"{label}.packet.json"
        manifest = work / f"{label}.manifest.json"
        runner.write_json(packet, {"schema": "1devteam.tgse.workbench.v1", "charter": {
            "project": "Packaging filename behavior", "baseline": BASELINE, "candidate": candidate,
            "objective": "Reject empty project names in wheel and source distribution filenames",
            "constraints": "Same independent witnesses, local Git objects, isolated pinned runtime",
            "structure": f"{OWNER} owns both filename parsers; see graft-baseline.json",
            "residuals": "Focused source slice and filename controls", "scenarios": scenarios,
        }})
        runner.write_json(manifest, {
            "repository": str(repo), "packet": str(packet), "output": str(output),
            "image": os.environ["TGSE_TEST_IMAGE"], "witnesses": witnesses,
            "docker_socket": os.environ.get("TGSE_TEST_SOCKET", "/var/run/docker.sock"),
            "timeout_seconds": 25,
        })
        actual = await attempt(manifest, output, label)
        for row in actual["results"]:
            assert row["witness_sha256"] == witness_digests[str(row["id"])]
            for side in ("baseline", "candidate"):
                assert row[side]["shadow_complete"] and row[side]["shadow_segments"] > 0
        return actual

    broken = await pair(unchanged, "original-failure")
    assert [row["candidate"]["outcome"] for row in broken["results"]] == ["pass", "fail", "fail", "pass"]
    owner_change = git(repo, "diff", BASELINE, UPSTREAM, "--", OWNER) + "\n"
    (output / "upstream-owner.diff").write_text(owner_change, encoding="utf-8")
    for ident, operation in ((2, "parse_wheel_filename"), (3, "parse_sdist_filename")):
        trace_path = output / broken["run"] / f"scenario-{ident}" / "candidate" / "shadow.json"
        trace = runner.load_json(trace_path, runner.LIMIT)
        assert any(segment["owner"] == "packaging/utils.py" and segment["operation"] == operation
                   for segment in trace["segments"]), operation
    corrected = correct_owner(repo, work / "candidate-index")
    (output / "agent-owner.diff").write_text(git(repo, "diff", BASELINE, corrected) + "\n", encoding="utf-8")
    fixed = await pair(corrected, "corrected")
    assert [row["baseline"]["outcome"] for row in fixed["results"]] == ["pass", "fail", "fail", "pass"]
    assert [row["candidate"]["outcome"] for row in fixed["results"]] == ["pass"] * 4
    for row in fixed["results"][1:3]:
        difference = row["first_observed_line_difference"]
        assert difference and difference["candidate"]["owner"] == "packaging/utils.py"
    upstream = await pair(UPSTREAM, "upstream-comparison")
    assert [row["candidate"]["outcome"] for row in upstream["results"]] == ["pass"] * 4
    print(f"Packaging MCP evidence: {broken['run']} -> {fixed['run']}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="tgse-packaging-") as directory:
        asyncio.run(qualify(options.repository.resolve(strict=True), options.output.resolve(strict=True),
                            Path(directory)))
