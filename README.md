# 1devteam Website

Public company site and browser-based G.R.A.F.T.+ reconstruction workbench for [1devteam](https://1devteam.com). This repository implements the website, not the Ajenda AI mission runtime or Machine-Native Substrate kernel.

## What the site provides

- Company, product, services, research, method, trust and contact pages.
- G.R.A.F.T.+: reconstruct source-derived facts from a GitHub revision and download an evidence pack for an external AI.
- A versioned engineering library containing public review editions of PRIDE, TGSE, TGSE+ and operational checklists.
- Dated portfolio and research references. Repository availability, local operation, research findings and production readiness are distinct.
- Contact through a prefilled email-client message, not a server-side delivery service.

Ajenda AI is presented as the flagship under private development. External project descriptions are not independent runtime verification.

## Development

Use Node.js 22 (see [.nvmrc](.nvmrc)) and the committed dependency lockfile.

```sh
npm ci
npm run dev
```

The application uses React 19, TypeScript, Vite, React Router, Tailwind CSS v4 and Radix-based components. Cloudflare Pages serves built assets and middleware.

Run the checks defined in [CI](.github/workflows/ci.yml):

```sh
npm run audit:prod-deps
npm run audit:deps
npm run lint
npm run audit:contrast
npm run audit:seo
npm test
npm run build
npx playwright install --with-deps chromium
npm run audit:browser
```

The build typechecks, bundles the client and SSR entry, prerenders pages and audits output and bundle budgets. Use `npm run preview` to preview the build locally, not as proof of Pages middleware behavior. [package.json](package.json) owns the commands.

## Site navigation

| Area | Routes |
| --- | --- |
| Company | /, /about, /services, /enterprise, /contact |
| Products and work | /products, /products/ajenda, /work |
| Reconstruction | /graft; /wiki canonicalizes to /graft |
| Research and reference | /research, /method, /wiki/:id, /insights, /insights/:slug |
| Engineering library | /library, /library/:slug, /library/:slug/:version |
| Trust and brand | /privacy, /terms, /trust, /brand |

[shared/route-manifest.json](shared/route-manifest.json) defines registered URLs and indexing policies. [src/App.tsx](src/App.tsx) defines client routing. A direct request to /graft/:projectId redirects to /graft because project state is not durable.

## G.R.A.F.T.+

Graph Reasoning for Architecture, Fidelity & Traceability is a fact instrument. The public reconstruction export does not plan, grant execution authority or authorize merges. The receiving AI owns impact analysis, proof selection, risk and recommendations.

The embedded browser port uses schema 1.14. Semantic authority resides in [1devteam/graft_plus](https://github.com/1devteam/graft_plus); synchronization is manual, with no cross-repository runtime dependency. Current provenance is pending review, with parity not claimed. See [GRAFT.md](docs/GRAFT.md) and [reconstruct.ts](src/lib/graft_plus/reconstruct.ts).

Public repositories can be read without a token subject to GitHub limits. The form accepts an optional session token for authorized access. Download before refreshing or leaving. The fact pack does not include a source archive; omitted files and unresolved references limit coverage.

G.R.A.F.T.1st is a separate intended-architecture research direction. Preserve the official names G.R.A.F.T.+, G.R.A.F.T.1st and package identifier graft_plus.

## Documentation

| Guide | Responsibility |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | Source ownership, rendering, reconstruction and publication |
| [G.R.A.F.T.+](docs/GRAFT.md) | Evidence contract, pack and manual synchronization |
| [Domain and deployment](docs/DOMAIN.md) | Pages release path, DNS, mail and rollback |
| [Release status](docs/RELEASE_STATUS.md) | Revision-specific verification and limitations |
| [Brand schema](docs/brand/SCHEMA.md) | Design specification and asset inventory |

Routine edits: [site.ts](src/data/site.ts) for company identity and contacts; [research.ts](src/data/research.ts) for research descriptions; [graftGuide.ts](src/data/graftGuide.ts) for workbench guidance; [src/pages](src/pages) and [src/components/home](src/components/home) for page content; [public/brand](public/brand) for logos; [src/index.css](src/index.css) for applied tokens.

Read owning source, callers and tests before modifying descriptions. Keep dated evidence and historical context distinct from current behavior. Update the owning guide and conflicting public copy together.

## Release and contact

The documented release authority is Cloudflare Pages Git integration from main, using npm run build and dist. Verify the deployment independently of CI. The retained Wrangler configuration is not production release authority. See [DOMAIN.md](docs/DOMAIN.md).

Public contacts: hello@1devteam.com and ajenda-ai@1devteam.com. The [email-routing contract](email-routing.json) specifies intended forwarding; live DNS and mail are external settings.

## Engineering document publication

The public library uses `shared/library-documents.json`, the existing route manifest and matching Markdown files under `public/documents/`. Add a new immutable edition rather than editing an already published version; append the new entry, update the slug's canonical version and register its reader routes, then regenerate the sitemap. Register each document's stable artifact ID in the canonical public knowledge register, retain the internal source and review record, and do not equate publication with methodological validation. The route audit verifies reader/download equality, aliases and version identities; the browser audit fetches each download. Keep internal working documents private, review confidentiality and maturity before publishing, and identify adaptations as public review editions, not verbatim source copies. Do not treat a successful build as proof of the methodology's effectiveness.
