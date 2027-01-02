# TGSE local paired runtime

**This is the separately installed, operator-owned execution mechanism.** The
public endpoint at https://1devteam.com/tgse/mcp remains the informational
workbench/GRAFT+ service. It cannot invoke this runner remotely, execute uploaded
source, or inspect private artifacts. A Codex client can use both servers:
the hosted one for method/charter/scoped reconstruction and the local one for
actual execution. GRAFT+ and Shadow remain instruments, never runtime authority.

## What it does

- Takes the existing workbench packet and exact local Git commit IDs, extracts
  fresh read-only source trees, and refuses symlinks/special files or oversized
  archives. Dirty worktrees, .git and uncommitted credentials are not mounted.
- Runs identical separately authored Python witnesses against baseline and
  candidate in fresh, digest-pinned **local Docker** containers. The operator
  preinstalls the runtime image and configures the local Unix socket explicitly.
  No automatic pulls, package installation, network, privileged container,
  host home, Docker socket mount, writable source, or application credential
  mounts. Projects must be compatible with the preinstalled image. Docker is a
  boundary for operator-controlled development code, not a hostile multi-tenant
  execution guarantee; the Docker daemon itself requires local trust.
- Saves actual exit codes, times, stdout/stderr with digests, metadata-only
  in-process Shadow Python call segments and selected line/exception events, and
  the first observed call/line sequence difference. Line identity uses source-statement hashes, avoiding mere line-number shifts without disclosing code text. A difference is a diagnostic
  lead, not a causal proof. Output overflow, timeout, incomplete or missing
  Shadow, and runtime failures are visible holds rather than passes. No payload
  values are inspected by Shadow. Raw stdout/stderr may contain application
  output and remain private. Python profiling can perturb execution and is not
  tamper-proof; asynchronous suspension denotes a segment boundary, not
  logical completion; non-Python subprocesses are not instrumented.
- Preserves local receipts and a new workbench-format packet in a per-run
  directory; the website recomputes the comparison. No imported verdict is
  trusted, no effect is promoted, no production certification is granted.

## Run locally on Linux/WSL with a functioning native Docker daemon

From the 1DevTeam website checkout:

```sh
cd ~/projects/1devteam-web/tools/tgse-runner
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
docker pull python:3.12-slim
docker image inspect --format '{{index .RepoDigests 0}}' python:3.12-slim
mkdir -p -m 700 "$HOME/tgse-evidence"
```

The explicitly pulled image is an operator choice. Copy its returned digest
into the manifest; the runtime never pulls automatically. A different approved
digest-pinned local Python image may contain the project's dependencies. It
must provide the `python` entry point and not impose additional runtime env
secrets. The source project must be a local Git checkout with both full commit
SHAs present. Use the existing TGSE workbench export with complete charter,
unique scenario IDs and both positive and failure scenarios. Each witness is
a small operator-authored Python program, stored outside the target repo.
Witness exit 0 means its independent assertion passed; nonzero is failure if
observation was complete. A witness that throws an expected domain exception
must independently assert that exception and exit successfully.

Example operator-owned manifest (replace the paths and digest):

```json
{
  "repository": "/home/me/projects/my-repo",
  "packet": "/home/me/tgse-projects/charter.json",
  "output": "/home/me/tgse-evidence",
  "image": "python@sha256:<actual-local-image-digest>",
  "docker_socket": "/var/run/docker.sock",
  "witnesses": {
    "1": "/home/me/tgse-projects/witnesses/positive.py",
    "2": "/home/me/tgse-projects/witnesses/failure.py"
  },
  "timeout_seconds": 25
}
```

Check the approved scope and execute manually:

```sh
.venv/bin/python runner.py inspect --manifest "$HOME/tgse-projects/manifest.json"
.venv/bin/python runner.py run --manifest "$HOME/tgse-projects/manifest.json"
```

Or register the local stdio server with Codex, keeping the existing hosted
TGSE server. The manifest, packet and witness bytes are bound on server startup;
an edit requires restarting the client/server. No tool parameter can pick a
new repository, image, command, credential, or witness.

```sh
codex mcp add tgse_local -- "$PWD/.venv/bin/python" "$PWD/server.py" --manifest "$HOME/tgse-projects/manifest.json"
codex mcp list
```

Then ask Codex to call `tgse_local_manifest` and, after reviewing the scope,
`tgse_run_pair`. The local execution lock holds one attempt per evidence directory.
For long paired runs, increase the Codex MCP tool timeout or use the CLI directly.
The runner supports at most eight paired scenarios and a timeout of up to 60 seconds
per container. Request cancellation with `tgse_local_cancel` using the run ID.

Import the returned `packet.json` into the TGSE website if appropriate;
sanitize confidential data first and do not send raw source/secret logs to the
public endpoint. The dashboard can read the run's `run.json` (schema
`1devteam.tgse.local-run.v1`), distinguishing running, held and completed.
Completed means that selected comparisons ran, not that the candidate passed
or that production is approved.

## Qualification

The independent historical repository control uses Pallets ItsDangerous,
commits `1a9b8d1f9968eb248bda69f39d373a6330b692ba` and
`c30678d19e37011890e2374cca04f7789e101793`: existing valid behavior should
remain correct, and a future-timestamp rejection changes from failed to passed.
The CI job runs actual Docker containers (no mocks) and actual MCP stdio
discovery and execution. It retains the external repository evidence. It also
checks that a dirty working tree does not execute, an unprivileged container
cannot change source or connect outbound, and a changed witness is rejected.
This is a first general Python lane; native database/service/browser and
multi-language runner support remain future increments.

## Use the Lab from the local companion

Build from this repository and launch the companion with the approved manifest.
Enter the process pairing code from the terminal in **Simulation
runs**. The code stays in memory and must be entered again after reloading.

```sh
npm ci
npm run build
python3 tools/tgse-runner/companion.py \
  --dist dist --manifest "$HOME/tgse-projects/manifest.json"
```

Open the loopback URL printed by the companion. In **Simulation runs**, select
a matching saved project or choose **Save approved charter**, then choose
**Run approved pair**. The browser polls
the run record for observed progress. Each side publishes a receipt when its
container exits, then the dashboard displays the paired outcome and any observed
first statement difference. Final evidence is reconciled through the existing
workspace store. A terminal hold before the source trees were exported retains
a run record without adding outcomes to the charter.

On reload, pair again and select the same attempt from **Recent local attempts**.
Use **Reconnect to attempt** to reconcile a running record after interruption.
A repeated identity retrieves the recorded terminal result instead of starting
a new attempt. If the prior process stopped abruptly, reconciliation checks for
its recorded disposable container before marking the attempt held. Start a new
attempt to execute the pair again. Cancellation is cooperative and may wait for
a bounded Git or Docker command and container cleanup.

Only the process that holds the local execution lock may run a pair for its
evidence directory. The stdio API also offers `tgse_local_recent`,
`tgse_local_evidence` and `tgse_local_cancel`. The existing `tgse_run_pair`
accepts an optional `tgse-<32 lowercase hex digits>` run ID, also accepted by
`runner.py run --run-id`. Use a fresh ID for each intentional new execution.
Use Git normally to prepare candidates in a separate checkout. Restart the
companion or stdio server with the revised operator-approved manifest before
running a new candidate. Keep the baseline and witness identities fixed during
an iteration unless the charter changes.

The local Lab uses a separate browser origin from the hosted Lab. Use the
workspace backup and restore controls to transfer existing projects if needed.
The hosted Lab can still import portable run evidence. Direct hosted-to-runner
pairing is unavailable in this revision.
