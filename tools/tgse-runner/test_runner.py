"""Local unit controls and true Docker integration when TGSE_TEST_IMAGE is set."""
import asyncio
import json
import os
from pathlib import Path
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
                                     {"tgse_local_manifest", "tgse_run_pair"})
                    result = await session.call_tool("tgse_local_manifest", {})
                    self.assertFalse(result.isError)
                    self.assertEqual(result.structuredContent["project"], "fixture")
                    (self.root / "positive.py").write_text("raise AssertionError('changed')")
                    result = await session.call_tool("tgse_run_pair", {})
                    self.assertTrue(result.isError)
        asyncio.run(inspect())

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
                                     {"tgse_local_manifest", "tgse_run_pair"})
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
