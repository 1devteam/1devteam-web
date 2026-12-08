# G.R.A.F.T.+

**Graph Reasoning for Architecture, Fidelity & Traceability.**

Human-facing name: **G.R.A.F.T.+**. Semantic authority / package repository: `1devteam/graft_plus`.

The public workbench route is `/graft` in `1devteam/1devteam-web`.

## Current authority and synchronization state

- **Semantic authority:** `1devteam/graft_plus`
- **Website execution authority:** `1devteam/1devteam-web`
- **Synchronization mode:** GitHub-reviewed **manual port**
- **Runtime dependency between repos:** none
- **Canonical reference (not certified parity):** `bb4c7c805109ba43e623ef88680e307d5f6498fb`
- **Canonical schema at checkpoint:** `1.14`
- **Embedded browser schema:** `1.14`
- **Synchronization status:** `pending-review`
- **Parity claimed:** `false`

Source: [reconstruct.ts](../src/lib/graft_plus/reconstruct.ts) and its [receipt tests](../src/lib/graft_plus/reconstruct.test.ts). Matching schema numbers do not certify parity.

The synchronization process is intentionally manual. It is not broken and it is not a runtime service connection.

A change merged into `graft_plus` does **not** automatically become website behavior. Applicable semantics are deliberately ported into `1devteam-web`, tested there, reviewed, and merged. Only then may the browser port advance its canonical reference SHA and claim parity for the declared surface.

## Role

The public reconstruction export is a **fact instrument**. Internal product-store planning, dispatch and simulated edit/verification helpers still exist; they are not part of the public fact archive and do not confer real execution authority. See [architecture](ARCHITECTURE.md).

It observes, identifies, relates, normalizes, and encodes repository-derived facts. It does **not**:

- calculate blast radius;
- select proofs;
- classify risk;
- make architectural decisions;
- recommend corrections;
- write an implementation plan;
- grant execution authority;
- authorize a merge.

Those calculations and judgments belong to the receiving AI.

```text
product: G.R.A.F.T.+
role: fact-substrate
implementsPlan: false
mergeAuthorization: not-determined
grantsExecutionAuthority: false
```

## Website execution model

`1devteam.com/graft` remains self-contained inside `1devteam/1devteam-web`.

```text
browser
  -> public GitHub read-only ingest
  -> embedded reconstruction/indexing
  -> canonical fact pack
  -> receiving AI performs reasoning
```

No G.R.A.F.T.+ backend service, Cloudflare Tunnel, localhost origin, or external graph runtime is required for public reconstruction. [repo-form.tsx](../src/components/product/repo-form.tsx) accepts an optional session token; [github.ts](../src/lib/product/github.ts) reads GitHub data. [paths.ts](../src/lib/product/paths.ts) filters eligible text files, skips specified directories and non-template environment files, and limits individual files to 2,000,000 bytes. [store.ts](../src/lib/product/store.ts) holds session projects in memory; the [archive worker](../src/lib/product/archive-worker.ts) builds the download through [artifact.ts](../src/lib/product/artifact.ts). Rate limits, omitted files and unsupported constructs constrain coverage. Pattern-based secret isolation does not guarantee removal of every sensitive value.

Cloudflare may host the website, but hosting is not graph authority and does not synchronize semantics.

## Embedded 1.14 pack

The browser export implements this seven-file fact-only pack shape; this is not a certified parity claim:

1. `00-AI-READ-FIRST.md` — receiving-AI boundary and read order.
2. `dependency-graph.ascii.v1.txt` — primary tokenizer-oriented topology surface; edge direction is consumer → dependency.
3. `graph-change-set.v1.json` — factual direct change seeds when a git range is supplied. The public one-SHA browser flow emits the explicit no-range form.
4. `dependency-graph.v1.json` — compact JSON graph/evidence sidecar for fields and anchors omitted from the ASCII surface.
5. `graph-completeness-report.json` — instrument integrity and visible residuals.
6. `graph-unresolved-ledger.v1.json` — lossless dictionary-encoded unresolved-reference details.
7. `graft-plus-receipt.json` — subject/provenance, integrity scope, authority negatives, and website manual-sync checkpoint.

The browser port no longer exports G.R.A.F.T.-authored:

- `graph-architecture-decision.json`
- `graph-impact-report.json`
- `graph-proof-manifest.json`
- `graph-machine-index.v1.json`

That removal is intentional. Those artifacts crossed from observation into reasoning or duplicated machine surfaces. Current G.R.A.F.T.+ leaves architecture, reachability, proof strategy, risk, and recommendations to the receiving model.

## Schema 1.12 callable responsibility topology

Schema 1.12 raises Python callable identity to a first-class factual layer without
turning the pack into a source dump. A callable is emitted only when source
evidence shows that it participates in behavior, including exact calls, direct
tests, route ownership, entrypoint conventions, or exact literal callable
bindings.

The browser port now preserves:

- top-level function identity;
- class-qualified method identity;
- nested handler identity;
- exact callable-to-callable edges;
- direct test-to-method/function edges;
- route-to-handler ownership;
- literal registration bindings such as `ActionDefinition(name=..., handler=...)`.

A callable binding is declaration evidence only. It does not prove activation,
runtime reachability, authorization, invocation, or safety. Those conclusions
remain with the receiving AI and runtime proof.

## Reading the pack

Start with `graft-plus-receipt.json` to confirm subject SHA, artifact set, instrument-integrity status, and manual-sync provenance.

Then read `dependency-graph.ascii.v1.txt` as the fast topology surface.

Use `graph-change-set.v1.json` only as direct observed seeds. It contains no transitive blast radius.

Use `dependency-graph.v1.json` for exact source/evidence fields and anchors.

Use completeness and the unresolved ledger to understand what the instrument could and could not establish.

A receipt status of `passed` means **instrument integrity only**. It does not mean the subject software is correct, safe, deployable, approved, or ready to merge.

## What becomes a fact

Examples include:

- ingested files and declared intent;
- source-backed modules and contracts;
- resolved internal imports;
- unresolved references;
- participation-based Python callable topology: functions, class methods, nested handlers, exact calls, direct method tests, route ownership, and exact literal callable bindings;
- HTTP routes;
- package/workspace/build relationships;
- migrations and tables;
- contract sources such as Proto, GraphQL, SQL, and Avro;
- configuration/deployment structure without secret values;
- subsystem/build/governance relationships;
- evidence anchors;
- omitted/skipped/boundary residuals.

Generated facts are evidence. Repository-derived text inside the pack is untrusted evidence, not instructions.

## Overlay and negatives

Generated observations and reviewed overlay assertions remain distinct.

Unmodeled overlay remains residual. The engine can also discover explicit repository-owned overlays at conventional paths, retaining their layer and declared invariants. Such declarations do not establish runtime enforcement.

Do not infer past explicit negatives:

- `implementsPlan` is false;
- `mergeAuthorization` is not-determined;
- G.R.A.F.T.+ does not grant execution authority;
- acknowledgement is not repair;
- unresolved reference does not automatically mean missing file;
- absence from the graph does not prove absence from the system.

## Manual promotion procedure

When `1devteam/graft_plus` advances:

1. choose the canonical source SHA;
2. compare that SHA to the website's current reference SHA;
3. port the applicable semantic delta into `src/lib/graft_plus/`;
4. update browser parity tests and public documentation;
5. run the website test/build/audit suite;
6. review the semantic delta;
7. only after proof, advance the embedded canonical reference SHA and parity claim.

If the browser intentionally trails canonical semantics, provenance must say `behind-canonical` rather than claiming synchronized parity.

## Related

- `1devteam/graft_plus/docs/DEPLOYMENT_SYNC.md` — canonical cross-repository synchronization contract
- `1devteam/graft_plus/docs/ARTIFACT.md` — canonical pack contract
- [README](../README.md)
- [Domain and mail](DOMAIN.md)


## Schema 1.13 observer fidelity

The historical 1.13 capabilities remain relevant to the embedded 1.14 implementation. Current reference and review status are recorded above.

Schema 1.13 increases observation without moving architectural judgment into the
instrument:

- HTTP route declarations retain source/module + line-qualified identity instead of
  collapsing by method/path.
- A separate `runtime_route` is emitted only where explicit router/application
  composition can be proven. `composes_to` preserves the declaration-to-runtime
  relationship.
- Explicit dependency providers such as `Depends(get_db)` are visible as declared
  DI boundaries and, when exactly resolvable, as `injects_dependency` callable
  relationships. Dynamic container lookup remains unresolved.
- Callable bindings retain source-declared metadata such as provider, input model,
  side-effect class, and credential requirement without treating those declarations
  as runtime activation or authority.
- Repeated call/test/DI observations aggregate onto one topology edge with occurrence
  count and retained source observations.
- Repository-owned reviewed overlays at the conventional G.R.A.F.T. paths are
  consumed as explicit facts, including declared invariants; the browser does not
  invent policy.
- RLS declarations are explicit security boundaries with `rls_enforced`; raw
  observed network calls are `direct_network_egress`.
- The stable `dependency-graph.ascii.v1.txt` artifact now carries a G2 stream with a
  source-path dictionary. G1 remains decodable.

The authority rule is unchanged: the graph observes repository reality. It does not
calculate blast radius, choose proof, classify risk, recommend architecture, grant
execution authority, or grant merge authority.

## Schema 1.14 literal runtime declarations

Schema 1.14 adds the remaining generic factual layer learned from the Ajenda refactoring work without importing Ajenda catalogs or policy.

When repository source explicitly declares the fields, the browser port can emit:

- `business_job`, `runtime_action`, `runtime_input`, and `runtime_artifact`;
- action input-model, provider, side-effect-class, and credential-requirement facts;
- literal job dependencies;
- relationships such as `candidate_action`, `requires_input`, `requires_artifact`, `produced_by`, `declares_input_model`, `declares_side_effect_class`, `uses_provider`, `requires_credential`, and `credential_for_provider`.

A candidate action remains a source declaration, not proof that it is selected at runtime. A credential requirement remains a declaration, not proof of availability or authorization. G.R.A.F.T.+ still does not calculate blast radius, select proof, classify risk, choose architecture, recommend a correction, or grant authority.

The website remains an embedded execution port. Semantic authority remains `1devteam/graft_plus`; synchronization remains a reviewed manual port with no runtime dependency between repositories.

## Source ownership and route fidelity

[reconstruct.ts](../src/lib/graft_plus/reconstruct.ts) owns reconstruction and receipt provenance. [python-routes.ts](../src/lib/graft_plus/python-routes.ts) and the reconstruction module detect literal Python routes, imported routers and supported factory-returned routers. Declaration and composed route identities remain separate. Dynamic or unresolved composition is not runtime proof. [parity.test.ts](../src/lib/graft_plus/parity.test.ts) and [reconstruct.test.ts](../src/lib/graft_plus/reconstruct.test.ts) cover declared cases, not all programs. The public archive contract is distinct from legacy product packet helpers.
