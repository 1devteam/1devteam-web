# TGSE integration handoff

## Pinned baseline and rollback

- Lab draft PR #55, `draft/lab-website-flow`
- Baseline commit `396cf2746598c331129042951474876691c502f3`
- Baseline tree `1b982d948f40374cbc0ac7f006cc29a35e6bff09`
- Remote advertised `main` at `fa6e8c4db9c056c4b44db692b09b96e07cc7e516`
- Integration branch `integration/tgse-integration-01`
- Git server advertised both refs over its read endpoint. The executor's Git TLS transport failed certificate validation. Reconstructed the shallow baseline from the GitHub archive and commit metadata, then verified the exact Git commit and tree against GitHub. Dependencies came from the pinned npm lock and the existing runner requirements.
- Review with `git diff 396cf2746598c331129042951474876691c502f3 HEAD`. Switch to the pinned draft to roll back code. Use a separate port to compare clean browser origins or keep the same port and export the workspace backup first. Run records live outside the Git checkout.

## Candidate checkpoints

| Scope | Commit | Tree |
| --- | --- | --- |
| Runner, Shadow and local MCP | `6e39f6f84c3898b0faf9e3b8c3fbbc5091150a00` | `fa99fb6d0482b1f0fcc1fa7320db318e188b5ab9` |
| Companion and dashboard | `af5c3389a2ecfd1b36099609c019863619689d1a` | `e72cc96694ba79dcdd865d2f31b23fa5d5854beb` |
| Pinned GitHub provider boundary | `f90646aca2c7fdc8a3a341b279533a93f31c5ba5` | `c98826f246d88a12b399dbf0921a7852038a78c1` |

The evidence packet records the exact final candidate commit and tree, including
verification controls and this handoff.

## Owners and evidence

| Milestone | Owner and status | Qualification boundary |
| --- | --- | --- |
| 1. Baseline | Website and runner pinned. Existing frontend 86 tests, build, 41-route prerender/SEO and contrast checks passed. Existing Python baseline passed five checks including actual MCP stdio. | Three original Docker tests required a preinstalled image and socket and were skipped here. The repository retains the original CI acceptance workflow. |
| 2. Runner and Shadow | Runner owns run IDs, atomic reports, cancellation, cleanup and packets. Shadow metadata is validated before a side result is accepted. The working record is updated as each side starts and exits. | Missing-socket and orphan-record holds were exercised without Docker. Positive container execution, real timeout, cancellation and runtime isolation require a real Docker host. |
| 3. Dashboard | Existing dashboard owns existing browser project and run storage. Loopback companion serves the existing built Lab and exposes only inspect, start, evidence, recent and cancel operations against the approved manifest. | Chromium exercised pairing, a genuine missing-Docker hold, saved-project preservation, reload, reconnect, cross-origin refusal and a mobile accessibility scan. Hosted pairing is unavailable. |
| 4. MCP | The local stdio endpoint uses the same approved scope and durable records. Hosted MCP remains stateless. Operators prepare candidates in local Git and reapprove manifest changes outside MCP. | Actual MCP discovery, durable held evidence retrieval and changed-witness refusal exercised. A complete new diagnosis, correction and paired Docker rerun is still pending. |
| 5. Providers | Local Git pins both commits and trees. The existing GitHub source reader now checks explicit pinned commit and tree identities before source reads. | GitHub identity mismatch control is at the adapter boundary. GitHub App remains a design, with no installation or live credentials. |

## Connection choice

The local companion uses numeric IPv4 loopback, an exact Host and browser Origin,
an operator-entered per-process code, same-origin fetch, a bounded API and no
CORS headers. The public CSP in `functions/_middleware.ts` allows same-origin
connections and specified public sources. The current deployed preview’s HTTP response confirmed that policy. It cannot
make this companion's same-origin requests. Its present route does not contain
the new UI, and no deployment is part of this candidate.

An explicit hosted-to-loopback design would need a preview-scoped CSP and exact
origin allowlist, browser local-network permission where applicable, per-session
pairing, and validation on the operator's actual browser and device. A browser
extension with native messaging avoids browser cross-origin network requests and
adds an installation and extension permission boundary. A relay would introduce
an internet-reachable control plane, extra credentials and operational costs.
The candidate uses the same-origin companion first. For the local TGSE page the
companion serves the built client entry. The prerendered overview produced a
React hydration error when opened directly at the runs fragment in Chromium.
The client entry keeps local tab selection and reload intact. Preview qualification needs
an authorized candidate preview and a Docker-equipped operator machine.

## GitHub App boundary

Use the existing pinned GitHub reader for public scope and local Git for execution.
An optional GitHub App should start with repository metadata and read-only
contents permission. Installations must be restricted to selected repositories.
A trusted operator-side component should issue short-lived installation tokens
limited to an approved installation, repository and permission subset. Keep
private keys and tokens out of browser storage, evidence packets and public MCP.
Compare the returned provider commit/tree identities to the local checkout prior
to running. Make PR and checks reporting separately opt-in, with minimal update
permissions and a review of the exact repository, commit and summary to publish.

## Restore the delivered branch

From a checkout containing the pinned Lab draft, extract the evidence ZIP.
Fetch the integration branch from its prerequisite-bound Git bundle:

```sh
git bundle verify /absolute/path/TGSE-INTEGRATION-01.bundle
git fetch /absolute/path/TGSE-INTEGRATION-01.bundle   refs/heads/integration/tgse-integration-01:refs/heads/integration/tgse-integration-01
git switch integration/tgse-integration-01
```

## Reproduce

```sh
npm ci
npm test
npm run lint
npm run build
npm run audit:seo
npm run audit:contrast
npx playwright install chromium
npm run audit:browser
python3 -m venv /tmp/tgse-venv
/tmp/tgse-venv/bin/pip install -r tools/tgse-runner/requirements.txt
/tmp/tgse-venv/bin/python -m unittest discover -s tools/tgse-runner -v
TGSE_PYTHON=/tmp/tgse-venv/bin/python node scripts/check-tgse-local.mjs
```

For positive runtime qualification, set `TGSE_TEST_IMAGE` to the actual digest of
a Python image already installed on the local Docker machine. Use
`TGSE_TEST_SOCKET` if the Unix socket differs from `/var/run/docker.sock`. Rerun
both the Python checks and dashboard check. The browser check creates a local
Git repository, tests a dirty working-tree control and uses independent witnesses
for FIFO preservation and empty-queue repair in actual containers when this
image is provided. Without it, the same browser journey qualifies a genuine
missing-socket hold. The historical external repository in
`.github/workflows/tgse-runner.yml` supplies a separate comparison witness.

The executor had neither Docker CLI nor a Docker socket. Its unprivileged
namespace exposed a single mapped user ID. The required container UID 65534
could not be established through the available tools. No cloud execution or
hosted preview was provisioned.
