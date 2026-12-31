import { Link } from 'react-router-dom'
import { Seo } from '@/components/shared/Seo'
import { Button } from '@/components/ui/button'
import { siteConfig } from '@/data/site'

const tools = [
  {number:'01',category:'Structural reconstruction',name:'G.R.A.F.T.+',description:'Map the architecture of a repository at a pinned revision. Inspect dependencies, contracts, evidence and unresolved boundaries, then take the fact pack into your engineering work.',route:'/graft',launch:'Open GRAFT+',docs:'/library/graft-plus/v1',docLabel:'Read the GRAFT+ guide',output:'Source map and fact pack'},
  {number:'02',category:'Engineering workspace',name:'TGSE',description:'Define a change, compare baseline and candidate, review GRAFT evidence and Shadow observations, and retain a traceable qualification record.',route:'/tgse',launch:'Open TGSE',docs:'/library/tgse/v1',docLabel:'Read the TGSE method',output:'Project charter and evidence comparison'},
] as const

export function LabPage() {
  return <>
    <Seo path="/lab" title="Engineering Lab" description="Use 1DevTeam engineering tools in one workspace: G.R.A.F.T.+ structural reconstruction and TGSE trace-grounded qualification."/>
    <section className="border-b border-[var(--border)] bg-[var(--navy-950)] text-white">
      <div className="container-site py-10 md:py-16">
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">1DevTeam / Engineering Lab</p><span className="rounded-full border border-slate-500 px-3 py-1 text-xs font-medium text-slate-200">Open evaluation</span></div>
        <h1 className="mt-5 max-w-4xl text-balance text-4xl font-semibold tracking-tight md:text-6xl">The Lab.</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-200">Inspect software. Map what exists. Qualify what changes. Work with real engineering evidence.</p>
        <div className="mt-6 flex flex-wrap gap-3"><Button asChild variant="secondary"><a href="#lab-tools">Explore tools</a></Button><Button asChild variant="outline" className="bg-white text-[var(--text)]"><Link to="/library">Open the Library</Link></Button></div>
      </div>
    </section>
    <section id="lab-tools" className="section-pad scroll-mt-20"><div className="container-site">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Toolbox</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Choose your starting point</h2></div><p className="max-w-md text-sm leading-relaxed text-[var(--text-muted)]">Tools available to evaluate now. Project evidence is browser-local; isolated execution requires the separately installed runner.</p></div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">{tools.map(tool=><article key={tool.name} className="flex min-w-0 flex-col rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-6 md:p-8">
        <div className="flex items-center justify-between gap-3"><span className="font-mono text-sm text-[var(--brand)]">{tool.number} / {tool.category}</span><span className="rounded-full bg-[var(--surface)] px-3 py-1 text-xs font-semibold text-[var(--text)]">Available</span></div>
        <h3 className="mt-5 text-3xl font-semibold tracking-tight">{tool.name}</h3><p className="mt-3 flex-1 text-base leading-relaxed text-[var(--text-muted)]">{tool.description}</p>
        <p className="mt-5 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">Output: <span className="font-medium text-[var(--text)]">{tool.output}</span></p>
        <div className="mt-5 flex flex-wrap items-center gap-3"><Button asChild><Link to={tool.route}>{tool.launch}</Link></Button><Link className="text-sm font-semibold text-[var(--brand)] underline" to={tool.docs}>{tool.docLabel}</Link></div>
      </article>)}</div>
    </div></section>
    <section className="border-y border-[var(--border)] bg-[var(--surface)] py-10"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">One engineering flow</p><h2 className="mt-2 text-2xl font-semibold tracking-tight">From structure to a justified change</h2>
      <ol className="mt-5 grid gap-4 sm:grid-cols-3">{[
        ['01','Reconstruct','Use GRAFT+ to produce a factual map at a specific revision.'],
        ['02','Compare','Bring the structural evidence into TGSE; define and run comparable scenarios.'],
        ['03','Review','Inspect verified observations, disagreements and remaining gaps before release.'],
      ].map(([n,title,body])=><li className="min-w-0 rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-4" key={n}><p className="font-mono text-xs text-[var(--brand)]">{n}</p><h3 className="mt-2 font-semibold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{body}</p></li>)}</ol>
    </div></section>
    <section className="section-pad"><div className="container-site grid gap-5 lg:grid-cols-2">
      <article className="rounded-[var(--radius-md)] border border-[var(--border)] p-6"><p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Lab accounts · planned</p><h2 className="mt-2 text-2xl font-semibold">Your own workspace</h2><p className="mt-3 text-[var(--text-muted)]">The direction is one customer account for saved projects, private evidence and access to paid capabilities. Today, evaluation is open and the workspace stays in your browser. Account sign-in, synchronization and billing are not yet available.</p></article>
      <article className="rounded-[var(--radius-md)] bg-[var(--navy-950)] p-6 text-white"><p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Managed engineering</p><h2 className="mt-2 text-2xl font-semibold">Need a change qualified?</h2><p className="mt-3 text-slate-200">Start with one small software change and agree on behavior, candidate revision and independent acceptance examples. Request a scope and quote for evidence-backed engineering.</p><Button asChild variant="secondary" className="mt-5"><a href={`mailto:${siteConfig.email}?subject=TGSE%20change%20qualification%20quote`}>Get a quote for one change</a></Button><p className="mt-2 text-xs text-slate-300">Opens an email draft. No automatic payment or commitment.</p></article>
    </div></section>
  </>
}
