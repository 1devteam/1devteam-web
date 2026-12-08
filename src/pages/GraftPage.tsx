import { GraftUserGuide } from "@/components/graft/user-guide";
import { GraftReconstruct } from "@/components/product/home";
import { GraftSession } from "@/components/product/shell";
import { Workspace } from "@/components/product/workspace";
import { PageHero } from "@/components/shared/PageHero";
import { Seo } from "@/components/shared/Seo";
import { Button } from "@/components/ui/button";
import { GRAFT_EMBEDDED_SCHEMA_VERSION } from "@/lib/graft_plus/reconstruct";
import { useProductStore } from "@/lib/product/store";

export function GraftPage({ seoPath = "/graft" }: { seoPath?: string }) {
  const activeId = useProductStore((s) => s.activeId);
  const active = useProductStore((s) => (activeId ? s.projects[activeId] : undefined));

  if (active) {
    return (
      <GraftSession>
        <Seo path={seoPath} />
        <Workspace projectId={active.id} />
      </GraftSession>
    );
  }

  return (
    <GraftSession>
      <Seo path={seoPath} />

      <PageHero
        eyebrow={`G.R.A.F.T.+ · v${GRAFT_EMBEDDED_SCHEMA_VERSION}`}
        title="Point G.R.A.F.T.+ at a public repository."
        description="G.R.A.F.T.+ reconstructs what exists into a compact machine topology, evidence graph, factual change set, completeness report, and residual ledger. Hand that pack to an AI; the AI owns blast radius, proof, risk, architecture, and recommendations."
      >
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <a href="#reconstruct">Paste a repository</a>
          </Button>
          <Button asChild variant="outline">
            <a href="#guide">How to read a pack</a>
          </Button>
        </div>
      </PageHero>

      <GraftReconstruct />
      <GraftUserGuide />

      <section className="border-t border-[var(--border)] bg-[var(--navy-950)] py-12 text-white">
        <div className="container-site max-w-4xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Evidence boundary</p>
          <p className="mt-3 text-xl font-semibold leading-relaxed">
            G.R.A.F.T.+ reconstructs what exists at one SHA. Implemented behavior is described as
            implemented. Overlay stays residual. An acknowledgement is not a repair.
          </p>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            It is a fact instrument, not a planner and not merge authority. It does not calculate blast radius, select proof, classify risk, make architecture decisions, or recommend changes. The map lives in this tab
            until you download it or leave. Reconstruct the same SHA to compare facts, subject to the same ingested files and detector version.
          </p>
        </div>
      </section>
    </GraftSession>
  );
}
