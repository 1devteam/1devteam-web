import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function GraftUserGuide() {
  return <section id="guide" className="scroll-mt-24 border-t border-[var(--border)] bg-[var(--surface)] py-8"><div className="container-site flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
    <div className="max-w-3xl"><h2 className="text-xl font-semibold tracking-tight">How to use the reconstruction</h2><p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">Reconstruct a repository at one revision, download its fact pack, or take structural evidence into TGSE. GRAFT+ supplies facts, not plans or execution authority. Read the full versioned guide in the Library.</p></div>
    <div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/library/graft-plus/v1">Read full guide</Link></Button><Button asChild variant="outline"><Link to="/lab">Back to Lab</Link></Button></div>
  </div></section>
}
