# TGSE runtime qualification handoff

The review branch is `integration/tgse-integration-02-review`. Its parent is
the exact delivered candidate `dbc0f295ed09e9226513814a87ed7de4943babf5`,
tree `82c79f6f734455c8796e122ba30d4f2a89db1e41`. The review target is
`draft/lab-website-flow` at the qualified Lab baseline
`396cf2746598c331129042951474876691c502f3`. Keep that nested draft PR
independent of the existing PR to main.

## Runtime qualification

| Owner | Change | Evidence |
| --- | --- | --- |
| TGSE Actions job | Pin the Docker Hub Python image by digest, check the existing Unix socket, execute the 13 Python checks, run the built Lab in Chromium and retain raw evidence. | Workflow prepared locally. No Actions run was created from this environment. |
| Browser acceptance | Observe the running side in the DOM; compare receipt, witness and log digests; check actual Shadow segments and final workspace outcomes. Reload and reconnect on mobile. | Both desktop and mobile accessibility scans passed on a genuine missing-socket hold. The positive Docker-controlled browser assertions still require CI. |
| Local engineering loop | Use real local MCP for a same-tree failed checkpoint, then a fresh candidate and the upstream fix with the same witnesses. Retain GRAFT+, exact source and archive IDs, witnesses and raw receipts. | Native Python reproduced two failures and both corrections passed four witnesses. The Docker-backed MCP attempt retained a genuine held run. |
| Hosted Lab | Keep the existing preview and public MCP separate from the operator's local credentials and source. | Prior hosted CSP permits same-origin and designated public sources. No candidate preview or authenticated hosted-to-local test ran. |

The four Packaging controls cover valid names and metadata, a missing wheel
project name, a missing source distribution project name, and malformed
metadata unrelated to empty names. The baseline
`fb82782df51f9a33bf9d2a489361a3784bb739ff` has tree
`9102c5591504ad610031bcfe6ee33292e348c4ee`. The upstream fix
`84833cc16be84bc7f1d9f64e2818afe0dd48aade` has tree
`bdb498bc3f426ac2dd7bc0700115782e0678b6e4`. The locally authored repair
adds empty-name guards to the two parser boundaries in
`src/packaging/utils.py`. It keeps the original source checkout untouched
via a disposable Git index. The native preflight records its exact commit,
tree, archive digest and unchanged witness hashes.

The 41-route browser audit remains the existing `npm run audit:browser` in
the regular CI job. The executor's Chromium had previously failed the font
CDN request with `net::ERR_EMPTY_RESPONSE`. The local retry uses the real
Outfit CSS and font bytes fetched separately over verified HTTPS, leaving
the actual route, layout and accessibility checks in place. The workflow
retains the original audit configuration.

## Publish and reproduce

This executor can fetch public Git objects with its CA bundle. Its Git
transport has no write credentials and GitHub rejected direct ref creation for
the local-only candidate with `422 Object does not exist`. GitHub CI and the
hosted preview depend on publication. From an authenticated checkout containing
the qualified Lab baseline, import the delivered Git bundle:

```sh
git bundle verify /absolute/path/TGSE-INTEGRATION-02.bundle
git fetch /absolute/path/TGSE-INTEGRATION-02.bundle \
  refs/heads/integration/tgse-integration-02-review:refs/heads/integration/tgse-integration-02-review
git push origin dbc0f295ed09e9226513814a87ed7de4943babf5:refs/heads/integration/tgse-integration-02-review
git push origin refs/heads/integration/tgse-integration-02-review
git switch integration/tgse-integration-02-review
gh pr create --draft --base draft/lab-website-flow \
  --head integration/tgse-integration-02-review \
  --title 'TGSE-INTEGRATION-02 actual runtime qualification' \
  --body-file docs/TGSE-INTEGRATION-02.md
```

If the branch already exists, verify its head before pushing and never force
the ref. Watch the TGSE isolated runner and CI jobs on that draft PR.

For an operator-controlled execution, clone or copy the public Packaging
repository with both pinned revisions available as full Git objects. Preload
the workflow's digest-pinned image and set `TGSE_TEST_IMAGE` to that reference
and `TGSE_TEST_SOCKET` to the operator's Docker Unix socket.

```sh
npm ci
npm run build
npx playwright install chromium
python -m pip install -r tools/tgse-runner/requirements.txt
python -m unittest discover -s tools/tgse-runner -v
TGSE_ACCEPTANCE_EVIDENCE="$PWD/../tgse-browser-evidence" node scripts/check-tgse-local.mjs
mkdir -m 700 "$PWD/../tgse-packaging-evidence"
python tools/tgse-runner/qualify_packaging.py \
  --repository /absolute/path/packaging --output "$PWD/../tgse-packaging-evidence"
npm run audit:browser
```

Once Git objects and the Python image are local, paired execution and the GRAFT+
source slice need no GitHub service calls. For anything beyond the existing
same-origin companion, first qualify a positive local run and verify the
actual candidate preview's CSP and browser permissions. Exact-origin pairing
would need a preview-only connection policy and operator-owned credentials.
A relay would add operational infrastructure and a remote control surface.
Keep the hosted path unavailable until it is exercised on an authorized
candidate preview. Roll back by switching to the original candidate or
closing the nested draft without merging it.
