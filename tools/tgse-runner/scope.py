"""Read and control only records bound to the operator's approved manifest."""
import json
from pathlib import Path

import runner


class ApprovedRunScope:
    """Shared local API for stdio and the loopback Lab."""

    def __init__(self, manifest: str | Path) -> None:
        self.manifest = Path(manifest).resolve(strict=True)
        _, _, self.output, _, _, self.binding = runner.config(self.manifest)

    def inspect(self) -> dict:
        return runner.manifest_info(self.manifest, self.binding)

    def execute(self, run_id: str | None = None) -> dict:
        return runner.run(self.manifest, self.binding, run_id)

    def record(self, run_id: str) -> tuple[Path, dict]:
        directory = runner.run_directory(self.output, run_id)
        report = runner.load_json(directory / "run.json", runner.LIMIT)
        if report["operator_binding_sha256"] != self.binding or report["run"] != run_id:
            raise runner.Hold("Run belongs to a different approved scope")
        return directory, report

    def recent(self) -> list[str]:
        records = []
        for entry in self.output.iterdir():
            if not runner.RUN_ID.fullmatch(entry.name):
                continue
            try:
                _, report = self.record(entry.name)
            except (OSError, ValueError, KeyError, runner.Hold):
                continue
            records.append((report["started_at"], entry.name))
        return [run_id for _, run_id in sorted(records, reverse=True)[:30]]

    def evidence(self, run_id: str) -> dict:
        directory = runner.run_directory(self.output, run_id)
        with (directory / "run.json").open("rb") as source:
            raw = source.read(runner.LIMIT + 1)
        if len(raw) > runner.LIMIT:
            raise runner.Hold("Run record exceeds the local size limit")
        report = json.loads(raw)
        if report["operator_binding_sha256"] != self.binding or report["run"] != run_id:
            raise runner.Hold("Run belongs to a different approved scope")
        packet = None
        if report["state"] != "running" and (directory / "packet.json").is_file():
            packet = runner.load_json(directory / "packet.json")
        # Keep byte identity with a manual import. Logs and traces remain in the evidence directory.
        return {"report": report, "report_json": raw.decode(), "packet": packet}

    def cancel(self, run_id: str) -> dict:
        directory, report = self.record(run_id)
        if report["state"] == "running":
            (directory / "cancel").touch(mode=0o600)
        return {"run": run_id, "state": report["state"]}
