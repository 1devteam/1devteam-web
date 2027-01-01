# Website architecture

Source baseline: [dee3b10e](https://github.com/1devteam/1devteam-web/commit/dee3b10e54b7eb52e99118d999aca29066305792). This repository implements the website and reconstruction workbench, not the external systems it describes.

## Request and rendering path

```text
Cloudflare Pages request
  -> functions/_middleware.ts
  -> route manifest + prerendered HTML
  -> metadata / CSP / redirects / HTTP status
  -> browser React application
```

[App.tsx](../src/App.tsx) owns client routes; [routeModules.ts](../src/routeModules.ts) preloads route modules. [prerender-entry.tsx](../src/prerender-entry.tsx) and [prerender.mjs](../scripts/prerender.mjs) render public pages at build time. [Pages middleware](../functions/_middleware.ts) selects prerendered documents using [route-manifest.json](../shared/route-manifest.json), rewrites metadata, applies nonce-based CSP and handles redirects and unknown application routes. Static assets pass through. /wiki canonicalizes to /graft; direct /graft/:projectId requests redirect to /graft.

[package.json](../package.json) defines the build and verification commands. [CI](../.github/workflows/ci.yml) checks dependency security, lint, contrast, SEO, reconstruction, prerendering, bundle budgets and browser behavior. Actual results belong in [release status](RELEASE_STATUS.md).

## Reconstruction workbench

```text
GraftPage -> GraftReconstruct -> RepoForm
  -> read-only GitHub ingestion at a resolved revision
  -> prepareIngest: filtering / indexing / secret isolation
  -> in-memory Zustand project
  -> Workspace: Overview / Files / Index
  -> CopyTrail -> archive worker -> buildGraftArchive -> reconstructPack
  -> downloadable fact pack
```

[GraftPage.tsx](../src/pages/GraftPage.tsx), [repo-form.tsx](../src/components/product/repo-form.tsx) and [workspace.tsx](../src/components/product/workspace.tsx) own the visible workflow. [github.ts](../src/lib/product/github.ts) reads repository data. [ingest.ts](../src/lib/product/ingest.ts), [paths.ts](../src/lib/product/paths.ts), [indexer.ts](../src/lib/product/indexer.ts) and [secrets.ts](../src/lib/product/secrets.ts) prepare input. The optional token is a session input. [store.ts](../src/lib/product/store.ts) holds projects in memory.

[copy-trail.tsx](../src/components/product/copy-trail.tsx) invokes the [archive worker](../src/lib/product/archive-worker.ts); [artifact.ts](../src/lib/product/artifact.ts) packages the output from [reconstruct.ts](../src/lib/graft_plus/reconstruct.ts). The archive is not a complete source archive. Repository-derived strings are untrusted evidence.

### Responsibility and observation limits

The product store also contains proposal, dispatch, edit, review and verification operations backed by [planner.ts](../src/lib/product/planner.ts), [roles.ts](../src/lib/product/roles.ts), [git.ts](../src/lib/product/git.ts) and [verify.ts](../src/lib/product/verify.ts). These internal workspace surfaces are distinct from the public fact export; their existence does not establish real execution or merge authority. Trace consumers before altering them.

Static detectors recognize supported source patterns. Dynamic constructs, missing inputs and unmodeled relationships constrain coverage. Declared routes and credential requirements do not prove runtime activation or authorization. The receiving AI owns architectural judgment. The canonical reference SHA is not a parity certificate. See [GRAFT.md](GRAFT.md).

## Engineering publication

[LibraryPage.tsx](../src/pages/LibraryPage.tsx) renders the entries in [library-documents.json](../shared/library-documents.json), selecting the last registered edition for each slug or an explicit requested version. The route audit enforces ascending editions, stable artifact identity across editions of a slug, version routes and canonical aliases. Markdown downloads under [public/documents](../public/documents) must match the registered reader content exactly; [check-routes.mjs](../scripts/check-routes.mjs) verifies this and [check-browser.mjs](../scripts/check-browser.mjs) checks the downloads.

The library contains public review editions, not internal working records or methodological validation. Append new editions instead of modifying published ones. Follow the publication policy in the [README](../README.md).

## Content and operational ownership

- [site.ts](../src/data/site.ts): company identity, contacts, navigation, portfolio and services.
- [research.ts](../src/data/research.ts): study framing, hypotheses and dated external engineering claims.
- [GRAFT+ v1 library document](../public/documents/graft-plus/v1.md): receiver guidance; align with archive and receipt.
- [wiki.ts](../src/data/wiki.ts) and [wikiFeatured.ts](../src/data/wikiFeatured.ts): conceptual references and historical research context.
- [ContactPage.tsx](../src/pages/ContactPage.tsx): mailto preparation, not server receipt.
- [index.css](../src/index.css) and [brand schema](brand/SCHEMA.md): applied UI tokens and design rules, respectively.
- [DOMAIN.md](DOMAIN.md): externally managed deployment, DNS and mail.

## Maintenance

Read owning source, consumers and tests before changing a contract description. Update the relevant guide and conflicting public text together. Distinguish source observation, executed runtime proof, historical claims and proposed work. Record exact revisions for verification results. External project capability and scientific conclusions require evidence from their respective repositories or research records; this guide does not establish them.
