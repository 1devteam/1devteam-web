# TGSE service — initial hybrid release

## Service boundary

1DevTeam provides managed, individually scoped structural assessment, simulation/remediation and implementation/verification. No price, time guarantee, automated acceptance or customer access is implied by the web page. The existing contact mailbox is the intake path; customers send their own request. The operator reviews each request, establishes scope and secure access, and can record it in the existing local 1DevTeam Commercial pipeline. The website does not claim email delivery or wire the site's public origin to that private local service.

Self-service at /tgse includes a private-in-tab charter, paired baseline/candidate scenario matrix, deterministic gap/regression/improvement comparison, and export/import. /graft remains the existing source reconstruction workbench. It supplies source evidence; it does not decide the plan. TGSE records the engineer's evidence and comparison; it does not certify results from user-entered strings. Source credentials, repository execution, uploads, customer accounts, billing and autonomous simulation are not implemented here.

## Workflow and ownership

- Customer or operator specifies observable desired behavior, invariants, pinned baseline and candidate.
- GRAFT+ supplies structural facts. Shadow, when applicable, observes the actual isolated runtime; neither grants authority.
- Engineer selects scenarios, runs both states under comparable conditions and records each outcome with source/log/receipt references. Include direct and failure/recovery paths. A failing candidate or missing references remains visible.
- Workbench computes the comparison. Editing relevant definitions invalidates affected claims. An imported verdict is never trusted; the comparison is recomputed.
- 1DevTeam verifies raw evidence and scope, reconciles faults at the owning layer, then prepares a reviewable patch and reproduction instructions. Production promotion is a distinct decision.

## Next service increment

Build a general, repository-independent TGSE execution package with the existing GRAFT+, Shadow, isolated runner and live standards; prove it against an external repository before offering remotely executed simulations. Customer-supplied code must execute in a separate restricted runner with tenant isolation, resource limits, no default secrets/network and authenticated job/artifact access. Do not run it on the public Pages origin or route it through Nested. Introduce job intake, retention policy, operator-controlled costs and verified evidence before promising hosted executions. Preserve compatibility with the commercial engagement pipeline rather than creating a second CRM.

## Release checks

Use the existing Pages Git-connected release path. Route manifest, sitemap, client routing, SSR routing, accessible controls, comparison tests, import/export and no automatic external calls are qualification surfaces. A PR is not a live deployment.

## MCP compatibility preview

The service exposes a stateless Streamable HTTP MCP endpoint at `https://1devteam.com/tgse/mcp` once deployed. It provides four deterministic operations:

- `tgse_method`: current procedure, responsibility boundaries and capabilities.
- `tgse_prepare_packet`: charter and scenario definitions, same packet schema as the website.
- `tgse_compare_packet`: recompute comparison for supplied observed results, no independent verification.
- `graft_reconstruct_sources`: a small supplied source slice (12 files, 24 KB aggregate), with input SHA256 hashes and actual existing GRAFT+ browser-port artifacts. The declared revision is not fetched or independently verified. Not a complete-repository map.

The endpoint is anonymous, stateless and does not retrieve private data, fetch external repositories, retain source or state, execute code, accept credentials, access customer accounts, spend money, or authorize deployment. Use only sanitized public inputs. Project packets remain client-owned and portable. Both request and response sizes are bounded; unsafe paths, credential-like inputs, batches and unknown hosts/origins are rejected. The existing site owns HTTP delivery. Real cloud execution and runtime Shadow instrumentation will require an authenticated isolated runner. No customer production credentials belong in this service.

For Codex CLI, after deployment is verified:

```sh
codex mcp add tgse --url https://1devteam.com/tgse/mcp
codex mcp list
```

For other compatible MCP clients, configure the same Streamable HTTP URL (no authentication for this public preview). For eligible ChatGPT workspace plans, add a custom MCP server through Plugins and review the tool metadata. This does not automatically install a plugin into a personal Dot or publish it in the directory. Public plugin distribution requires separate review. In all cases the receiving AI guides the engineering process and retains the packet.

## Local runner release

The separately installed [TGSE local paired Python runner](../tools/tgse-runner/README.md) provides actual digest-pinned Docker execution, Python Shadow traces, and local reusable receipts. It is a separate operator-configured stdio MCP connection, not remote execution exposed by the website. It uses the identical workbench charter format, accepts no arbitrary command through MCP, and does not transmit artifacts to the hosted service. Historical external repository and isolation controls are exercised in the dedicated runner CI. Hosted authentication, multi-tenant isolated execution, database/service orchestration, and external evidence attestation remain unimplemented.

## TGSE website dashboard

The dashboard is at `/tgse` on the existing website. Hosted MCP discovery is
checked live from the browser. The browser-owned workspace saves project
charters, imported local-run reports and GRAFT+ graph summaries, with portable
JSON backup and restore. Import `run.json` and optionally its matching
`packet.json`: project/revision/scenario/outcome/receipt references must agree.
Run comparisons derive from the reported sides, not imported verdict text.
Shadow completeness, durations, outcome and first observed statement difference
are visible. The public historical reference is sourced from exact qualified
GitHub CI artifact 18291726166 (SHA256
f770993d807a2cbf72b3bf5bc8913a4c90e3fd7b25908f4223453d7d67235680);
it is kept separate from a visitor's real workspace.

No browser project data, run artifacts or structural evidence are uploaded by
the dashboard. Browser storage is not an authenticated private account or
cross-device synchronization; preserve backups and do not enter secrets. The
existing hosted MCP still provides only its four deterministic stateless tools,
and the local Docker runner remains separately installed/operator-owned.

The TGSE route is lazy-loaded. Its own gzip budget is 18 KiB; the pre-dashboard total for all other JS remains bounded at 216 KiB (previous exact CI 220 KiB total including a 4.63 kB TGSE route). Entry and largest-chunk budgets remain unchanged.
