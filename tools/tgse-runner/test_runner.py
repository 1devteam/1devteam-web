"""Local unit controls and true Docker integration when TGSE_TEST_IMAGE is set."""
import asyncio
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import runner

class TestRunner(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = Path(self.temp.name)
        self.root = root
        self.repo = root / "repo"
        self.repo.mkdir()
        self.output = root / "out"
        self.output.mkdir()
        subprocess.run(["git", "init", "-q", str(self.repo)], check=True)
        self.git("config", "user.name", "TGSE Test")
        self.git("config", "user.email", "test@example.invalid")
        (self.repo / "calc.py").write_text("def total(x):\n    return x - 1\n")
        self.git("add", ".")
        self.git("commit", "-qm", "baseline")
        baseline = self.git("rev-parse", "HEAD")
        (self.repo / "calc.py").write_text("def total(x):\n    if x < 0: raise ValueError('negative')\n    return x + 1\n")
        self.git("commit", "-qam", "candidate")
        candidate = self.git("rev-parse", "HEAD")
        (self.repo / "calc.py").write_text("raise RuntimeError('dirty live tree must not execute')\n")
        (root / "positive.py").write_text("from calc import total\nassert total(2)==3\n")
        (root / "failure.py").write_text("from calc import total\ntry:\n    total(-2)\nexcept ValueError:\n    pass\nelse:\n    raise AssertionError('negative accepted')\n")
        self.packet = root / "packet.json"
        self.manifest = root / "manifest.json"
        self.data = {"schema": "1devteam.tgse.workbench.v1", "comparison": {"forged": True},
                     "charter": {"project": "fixture", "baseline": baseline, "candidate": candidate,
                                 "objective": "correct calculation", "constraints": "no external effect",
                                 "structure": "calc.total", "residuals": "",
                                 "scenarios": [{"id": k, "name": name, "expected": expectation, "kind": kind,
                                                "baseline": "pass", "candidate": "pass",
                                                "baselineEvidence": "FORGED", "candidateEvidence": "FORGED"}
                                               for k, name, expectation, kind in [
                                                   (1, "addition", "assert output", "positive"),
                                                   (2, "refusal", "reject negative", "failure")]]}}
        runner.write_json(self.packet, self.data)
        self.raw = {"repository": str(self.repo), "packet": str(self.packet),
                    "image": os.environ.get("TGSE_TEST_IMAGE", "python@sha256:" + "a"*64),
                    "witnesses": {"1": str(root / "positive.py"), "2": str(root / "failure.py")},
                    "output": str(self.output), "docker_socket": os.environ.get("TGSE_TEST_SOCKET", "/var/run/docker.sock"),
                    "timeout_seconds": 20}
        runner.write_json(self.manifest, self.raw)

    def tearDown(self):
        try:
            evidence = os.environ.get("TGSE_TEST_EVIDENCE")
            if evidence:
                for record in self.output.glob("tgse-*"):
                    shutil.copytree(record, Path(evidence) / self._testMethodName / record.name)
        finally:
            self.temp.cleanup()

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.repo), *args], text=True).strip()

    def test_exact_archive(self):
        record = runner.export_commit(self.repo, self.data["charter"]["baseline"], self.root / "archive")
        self.assertIn("x - 1", (self.root / "archive/calc.py").read_text())
        self.assertEqual(record["tree"], self.git("rev-parse", self.data["charter"]["baseline"]+"^{tree}"))

    def test_reject_non_exact_revision(self):
        with self.assertRaises((runner.Hold, subprocess.CalledProcessError)):
            runner.export_commit(self.repo, "HEAD", self.root / "archive")

    def test_invalid_image_rejected(self):
        self.raw["image"] = "python:latest"
        runner.write_json(self.manifest, self.raw)
        with self.assertRaises(runner.Hold):
            runner.config(self.manifest)

    def test_shadow_exact_observer(self):
        # Exercise the real observer separately without pretending a container ran.
        import shadow_probe as probe
        import sys
        actor = {}
        exec(compile("def f(x):\n    return x+1", "/source/calc.py", "exec"), actor)
        sys.setprofile(probe.observe)
        sys.settrace(probe.trace_lines)
        try:
            self.assertEqual(actor["f"](4), 5)
        finally:
            sys.settrace(None)
            sys.setprofile(None)
        self.assertEqual(probe.rows[-1]["operation"], "f")
        self.assertEqual(probe.rows[-1]["owner"], "calc.py")
        self.assertTrue(any(x["event"] == "line" for x in probe.lines))
        self.assertEqual(probe.counts["completed"], probe.counts["starts"])
        self.assertEqual(len(probe.active), 0)

    def test_stdio_discovery_and_changed_witness_hold_without_docker(self):
        # Local inspection transport control only, no fake successful execution.
        from mcp import ClientSession, StdioServerParameters
        from mcp.client.stdio import stdio_client
        import sys
        self.raw["docker_socket"] = str(self.root / "inspection.sock")
        runner.write_json(self.manifest, self.raw)
        async def inspect():
            params = StdioServerParameters(command=sys.executable, args=[
                str(runner.HERE / "server.py"), "--manifest", str(self.manifest)])
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    tools = await session.list_tools()
                    self.assertEqual({t.name for t in tools.tools},
                                     {"tgse_local_manifest", "tgse_run_pair", "tgse_local_recent",
                                      "tgse_local_evidence", "tgse_local_cancel"})
                    result = await session.call_tool("tgse_local_manifest", {})
                    self.assertFalse(result.isError)
                    self.assertEqual(result.structuredContent["project"], "fixture")
                    run_id = "tgse-" + "3" * 32
                    held = await session.call_tool("tgse_run_pair", {"run_id": run_id})
                    self.assertFalse(held.isError)
                    self.assertEqual(held.structuredContent["state"], "held")
                    observed = await session.call_tool("tgse_local_evidence", {"run_id": run_id})
                    self.assertFalse(observed.isError)
                    self.assertEqual(observed.structuredContent["report"]["run"], run_id)
                    self.assertIn("Docker socket", observed.structuredContent["report"]["hold"])
                    (self.root / "positive.py").write_text("raise AssertionError('changed')")
                    result = await session.call_tool("tgse_run_pair", {})
                    self.assertTrue(result.isError)
        asyncio.run(inspect())

    def test_durable_missing_docker_hold_and_retry(self):
        from scope import ApprovedRunScope
        self.raw["docker_socket"] = str(self.root / "missing.sock")
        runner.write_json(self.manifest, self.raw)
        scope = ApprovedRunScope(self.manifest)
        run_id = "tgse-" + "1" * 32
        self.assertEqual(scope.inspect()["trees"]["baseline"], self.git("rev-parse", self.data["charter"]["baseline"] + "^{tree}"))
        self.assertEqual(scope.execute(run_id)["state"], "held")
        first = scope.evidence(run_id)
        self.assertIn("Docker socket", first["report"]["hold"])
        self.assertNotIn("FORGED", json.dumps(first["packet"]))
        self.assertEqual(scope.execute(run_id)["state"], "held")
        self.assertEqual(scope.evidence(run_id), first)
        self.assertEqual(scope.recent(), [run_id])
        self.assertEqual(scope.cancel(run_id)["state"], "held")
        import sys
        cli = subprocess.run([sys.executable, str(runner.HERE / "runner.py"), "run",
                              "--manifest", str(self.manifest), "--run-id", run_id],
                             capture_output=True, text=True)
        self.assertEqual(cli.returncode, 2, cli.stderr)
        self.assertEqual(json.loads(cli.stdout)["run"], run_id)

    def test_interrupted_record_is_held_without_reexecution(self):
        from scope import ApprovedRunScope
        self.raw["docker_socket"] = str(self.root / "missing.sock")
        runner.write_json(self.manifest, self.raw)
        scope = ApprovedRunScope(self.manifest)
        first = scope.execute()
        report_path = Path(first["report"])
        report = runner.load_json(report_path)
        report["state"] = "running"
        runner.write_json(report_path, report)
        scope.execute(first["run"])
        self.assertEqual(scope.evidence(first["run"])["report"]["hold"], "interrupted")

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_real_timeout_and_regression(self):
        self.raw["timeout_seconds"] = 3
        runner.write_json(self.manifest, self.raw)
        (self.root / "positive.py").write_text("from calc import total\nassert total(2)==1\n")
        (self.root / "failure.py").write_text(
            "from calc import total\nimport time\ntotal(2)\ntime.sleep(15)\n"
        )
        result = runner.run(self.manifest)
        self.assertEqual(result["state"], "held")
        regression, timeout = result["results"]
        self.assertEqual([regression[s]["outcome"] for s in ("baseline", "candidate")], ["pass", "fail"])
        self.assertEqual([timeout[s]["hold"] for s in ("baseline", "candidate")], ["timeout", "timeout"])

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_real_missing_python_dependency_after_target_call(self):
        (self.root / "positive.py").write_text(
            "from calc import total\ntotal(2)\nimport tgse_uninstalled_control_dependency\n"
        )
        result = runner.run(self.manifest)
        self.assertEqual(result["state"], "held")
        self.assertEqual(result["results"][0]["candidate"]["hold"], "missing_python_dependency")

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_real_cancellation(self):
        import sys
        import time
        from scope import ApprovedRunScope

        (self.root / "positive.py").write_text(
            "from calc import total\nimport time\ntotal(2)\ntime.sleep(15)\n"
        )
        scope = ApprovedRunScope(self.manifest)
        run_id = "tgse-" + "2" * 32
        args = [sys.executable, str(runner.HERE / "runner.py"), "run",
                "--manifest", str(self.manifest), "--run-id", run_id]
        with subprocess.Popen(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as proc:
            try:
                until = time.monotonic() + 15
                while time.monotonic() < until:
                    try:
                        _, report = scope.record(run_id)
                        if report.get("active"):
                            break
                    except FileNotFoundError:
                        pass
                    time.sleep(0.05)
                else:
                    self.fail("Docker side never started")
                self.assertEqual(scope.cancel(run_id)["state"], "running")
                stdout, stderr = proc.communicate(timeout=20)
                self.assertEqual(proc.returncode, 2, stderr)
                self.assertEqual(json.loads(stdout)["state"], "held")
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=20)
        self.assertEqual(scope.evidence(run_id)["report"]["hold"], "cancelled")
        docker = runner.docker_prefix(self.raw)
        self.assertEqual(runner.command(docker + ["ps", "-aq", "--filter", f"name=^{run_id}-"]), "")

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_real_paired_execution(self):
        result = runner.run(self.manifest)
        self.assertEqual(len(result["results"]), 2)
        for row in result["results"]:
            self.assertEqual(row["baseline"]["outcome"], "fail")
            self.assertEqual(row["candidate"]["outcome"], "pass")
            self.assertGreater(row["baseline"]["shadow_segments"], 0)
            self.assertGreater(row["candidate"]["shadow_segments"], 0)
        packet = runner.load_json(result["packet"])
        self.assertNotIn("comparison", packet)
        self.assertNotIn("FORGED", json.dumps(packet))
        self.assertIn("dirty live tree", (self.repo / "calc.py").read_text())

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_mcp_end_to_end(self):
        from mcp import ClientSession, StdioServerParameters
        from mcp.client.stdio import stdio_client
        import sys
        async def call():
            params = StdioServerParameters(command=sys.executable, args=[
                str(runner.HERE / "server.py"), "--manifest", str(self.manifest)])
            async with stdio_client(params) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    tools = await session.list_tools()
                    self.assertEqual({t.name for t in tools.tools},
                                     {"tgse_local_manifest", "tgse_run_pair", "tgse_local_recent",
                                      "tgse_local_evidence", "tgse_local_cancel"})
                    inspect = await session.call_tool("tgse_local_manifest", {})
                    self.assertFalse(inspect.isError)
                    result = await session.call_tool("tgse_run_pair", {})
                    self.assertFalse(result.isError, str(result))
                    self.assertEqual(result.structuredContent["state"], "completed")
                    for row in result.structuredContent["results"]:
                        self.assertEqual(row["baseline"]["outcome"], "fail")
                        self.assertEqual(row["candidate"]["outcome"], "pass")
                    # A post-authorization witness change must fail loudly.
                    (self.root / "positive.py").write_text("raise AssertionError('changed')")
                    result = await session.call_tool("tgse_run_pair", {})
                    self.assertTrue(result.isError)
        asyncio.run(call())

    @unittest.skipUnless(os.environ.get("TGSE_TEST_IMAGE"), "requires real local Docker image")
    def test_no_network_and_readonly(self):
        # Both target runs call genuine source and verify the isolation controls.
        (self.root / "positive.py").write_text(
            "from calc import total\nimport pathlib,socket,os\n"
            "total(0)\nassert os.getuid()==65534\n"
            "try:\n    pathlib.Path('/source/new').write_text('x')\n"
            "except OSError:\n    pass\nelse:\n    raise AssertionError('source writable')\n"
            "s=socket.socket()\ns.settimeout(1)\n"
            "try:\n    s.connect(('1.1.1.1',443))\n"
            "except OSError:\n    pass\nelse:\n    raise AssertionError('network reachable')\n")
        result = runner.run(self.manifest)
        row = result["results"][0]
        self.assertEqual(row["baseline"]["outcome"], "pass")
        self.assertEqual(row["candidate"]["outcome"], "pass")
        self.assertFalse((self.repo / "new").exists())

if __name__ == "__main__":
    unittest.main()
