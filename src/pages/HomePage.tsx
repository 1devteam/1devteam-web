import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { SnapshotArtifact } from '@/components/artifacts/SnapshotArtifact'
import { Seo } from '@/components/shared/Seo'
import { Button } from '@/components/ui/button'
import { siteConfig } from '@/data/site'

const InteractiveArchitectureGraph = lazy(() => import('@/components/architecture/InteractiveArchitectureGraph').then(module => ({default:module.InteractiveArchitectureGraph})))
const organizationJsonLd = {
  '@context':'https://schema.org','@type':'Organization',name:siteConfig.name,url:siteConfig.url,description:siteConfig.description,email:siteConfig.email,sameAs:[siteConfig.social.github,siteConfig.social.linkedin],
}

export function HomePage() {
  const [graphOpen,setGraphOpen]=useState(false)
  return <>
    <Seo description={siteConfig.description} path="/" jsonLd={organizationJsonLd}/>
    <section className="border-b border-[var(--border)] bg-[linear-gradient(155deg,#ffffff_0%,var(--bg)_54%,var(--surface)_100%)]">
      <div className="container-site py-12 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand)]">Software Development · Applied R&amp;D</p>
        <h1 className="mt-5 max-w-5xl text-balance text-4xl font-semibold tracking-tight md:text-6xl lg:text-[4rem]">{siteConfig.tagline}</h1>
        <p className="mt-5 max-w-3xl text-lg leading-relaxed text-[var(--text-muted)]">We develop software systems and practical engineering tools alongside AI. Our focus is difficult problems, coherent architecture and verified results.</p>
        <div className="mt-7 flex flex-wrap gap-3"><Button asChild size="lg"><Link to="/lab">Explore the Lab <ArrowRight className="h-4 w-4" aria-hidden/></Link></Button><Button asChild variant="outline" size="lg"><Link to="/contact">Discuss a project</Link></Button></div>
      </div>
    </section>
    <section className="section-pad"><div className="container-site grid gap-5 md:grid-cols-2">
      <article className="rounded-[var(--radius-md)] border border-[var(--border)] bg-white p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">01 / 1DevTeam</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Work with us.</h2><p className="mt-3 leading-relaxed text-[var(--text-muted)]">Custom software, product development and existing-system remediation. We work from the actual problem to an implemented, tested result.</p>
        <ul className="mt-4 space-y-1 text-sm text-[var(--text-muted)]"><li>Software architecture and implementation</li><li>Integration, repair and verification</li><li>Applied research and development</li></ul>
        <div className="mt-5 flex flex-wrap gap-3"><Button asChild><Link to="/services">Engineering services</Link></Button><Button asChild variant="outline"><Link to="/work">View our work</Link></Button></div>
      </article>
      <article className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">02 / The Lab</p><h2 className="mt-3 text-3xl font-semibold tracking-tight">Use our tools.</h2><p className="mt-3 leading-relaxed text-[var(--text-muted)]">Our engineering workspace brings structural reconstruction and trace-grounded qualification together. Explore real working tools rather than just descriptions.</p>
        <ul className="mt-4 space-y-1 text-sm text-[var(--text-muted)]"><li>G.R.A.F.T.+ — source and architecture evidence</li><li>TGSE — qualified engineering workflow</li><li>Shadow — runtime observation through the local runner</li></ul>
        <div className="mt-5 flex flex-wrap gap-3"><Button asChild><Link to="/lab">Enter the Lab</Link></Button><Button asChild variant="outline"><Link to="/library">Read the Library</Link></Button></div>
      </article>
    </div></section>
    <section className="border-y border-[var(--border)] bg-[var(--surface)] py-10"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Current product research</p><div className="mt-3 grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"><div><h2 className="text-2xl font-semibold tracking-tight">Ajenda AI</h2><p className="mt-2 max-w-3xl text-[var(--text-muted)]">Structured execution software for objectives, missions, state, review and controlled actions. Private development; locally operational, not a public Lab tool.</p></div><Button asChild variant="outline"><Link to="/products/ajenda">Explore product</Link></Button></div>
    </div></section>
    <section id="rd-program" className="section-pad scroll-mt-24"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Research and engineering evidence</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Methods, findings and technical records</h2><p className="mt-3 max-w-3xl text-[var(--text-muted)]">The evidence behind our work belongs in the research program and versioned Library. The original public technical illustrations remain available below.</p>
      <div className="mt-5 flex flex-wrap gap-3"><Button asChild><Link to="/library">Open the Library</Link></Button><Button asChild variant="outline"><Link to="/research">R&amp;D program</Link></Button><Button asChild variant="outline"><Link to="/method">Engineering method</Link></Button></div>
      <div className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
        <details id="pride-protocol" className="scroll-mt-24 py-4"><summary className="cursor-pointer font-semibold">PRIDE working formulation</summary><figure className="mt-4 max-w-xl"><img src="/artifacts/pride-protocol-working.svg" alt="PRIDE Protocol working formulation" loading="lazy" decoding="async" className="w-full rounded-[var(--radius-md)] bg-[#282828]"/><figcaption className="mt-2 text-sm text-[var(--text-muted)]">Preserved public working formulation. <Link className="underline" to="/library/pride/v1">Read PRIDE</Link>.</figcaption></figure></details>
        <details id="snapshot" className="scroll-mt-24 py-4"><summary className="cursor-pointer font-semibold">Snapshot project-context transfer</summary><div className="mt-4"><SnapshotArtifact/></div></details>
        <details id="architecture-graph" className="scroll-mt-24 py-4" onToggle={e=>setGraphOpen(e.currentTarget.open)}><summary className="cursor-pointer font-semibold">Ajenda Architectural Graph · reviewed public projection</summary><p className="mt-3 text-sm text-[var(--text-muted)]">Selected real nodes and mapped calls, test and definition relationships.</p>{graphOpen&&<Suspense fallback={<div className="min-h-64" role="status">Loading interactive architecture inspection…</div>}><InteractiveArchitectureGraph compact/></Suspense>}</details>
      </div>
    </div></section>
    <section className="bg-[var(--navy-950)] py-9 text-white"><div className="container-site flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-2xl font-semibold">Let's put the right tools to work.</h2><p className="mt-2 text-sm text-slate-300">Explore independently or discuss a managed engineering engagement.</p></div><Button asChild variant="secondary"><Link to="/lab">Open the Lab</Link></Button></div></section>
  </>
}
