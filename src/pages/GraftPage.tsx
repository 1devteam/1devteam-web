import { Link } from "react-router-dom";
import { GraftUserGuide } from "@/components/graft/user-guide";
import { GraftReconstruct } from "@/components/product/home";
import { GraftSession } from "@/components/product/shell";
import { Workspace } from "@/components/product/workspace";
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

      <section className="border-b border-[var(--border)] py-8 md:py-12"><div className="container-site">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">Lab / G.R.A.F.T.+ · v{GRAFT_EMBEDDED_SCHEMA_VERSION}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Reconstruct a repository.</h1>
        <p className="mt-3 max-w-3xl text-[var(--text-muted)]">Map source structure, contracts and dependency evidence at a pinned revision. GRAFT+ produces a fact pack; it does not authorize changes.</p>
        <div className="mt-5 flex flex-wrap gap-3"><Button asChild><a href="#reconstruct">Paste a repository</a></Button><Button asChild variant="outline"><Link to="/lab">Back to Lab</Link></Button><Button asChild variant="outline"><Link to="/library/graft-plus/v1">Full guide</Link></Button></div>
      </div></section>

      <GraftReconstruct />
      <GraftUserGuide />


    </GraftSession>
  );
}
