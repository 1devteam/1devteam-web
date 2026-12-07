import { Link, useParams } from 'react-router-dom'
import { PageHero } from '@/components/shared/PageHero'
import { Seo } from '@/components/shared/Seo'
import { Button } from '@/components/ui/button'
import { NotFoundPage } from '@/pages/NotFoundPage'
import documents from '../../shared/library-documents.json'

const latest = [...new Map(documents.map((document) => [document.slug, document])).values()]

export function LibraryPage() {
  const { slug, version } = useParams<{ slug: string; version: string }>()
  if (slug) {
    const entry = version
      ? documents.find((document) => document.slug === slug && document.edition === version)
      : latest.find((document) => document.slug === slug)
    if (!entry) return <NotFoundPage />
    const path = version ? `/library/${slug}/${version}` : `/library/${slug}`
    return (
      <>
        <Seo title={entry.title} description={entry.summary} path={path} type="article" />
        <PageHero eyebrow="Engineering library · Public review edition" title={entry.title} description={entry.summary}>
          <p className="text-sm font-semibold text-[var(--text)]">{entry.status}</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Artifact ID: {entry.artifactId}</p>
          <p className="mt-2 text-sm text-[var(--text-muted)]">Source: {entry.sourceVersion} · Public edition {entry.edition} · {entry.editionDate}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="outline"><a href={`/documents/${entry.slug}/${entry.edition}.md`} download>Download Markdown</a></Button>
            <Button asChild variant="outline"><Link to="/library">All documents</Link></Button>
          </div>
        </PageHero>
        <section className="section-pad">
          <article className="container-site max-w-4xl">
            <p className="mb-8 border-l-4 border-[var(--brand)] pl-4 text-base leading-relaxed text-[var(--text-muted)]">This is a public-facing review edition, not a verbatim copy of internal working records or a claim of full validation.</p>
            {entry.sections.map((section) => (
              <section key={section.heading} className="border-t border-[var(--border)] py-7">
                <h2 className="text-2xl font-semibold tracking-tight">{section.heading}</h2>
                {section.paragraphs.map((paragraph, index) => <p key={index} className="mt-4 text-[17px] leading-relaxed text-[var(--text-muted)]">{paragraph}</p>)}
              </section>
            ))}
            <h2 className="mt-8 text-xl font-semibold">Available editions</h2>
            <ul className="mt-3 space-y-3">
              {documents.filter((document) => document.slug === slug).map((document) => (
                <li key={document.edition}><Link className="font-semibold text-[var(--brand)] underline" to={`/library/${slug}/${document.edition}`}>Public edition {document.edition}</Link></li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-[var(--text-muted)]">Cite the version-specific URL when referring to this edition. Later editions may revise the methodology.</p>
          </article>
        </section>
      </>
    )
  }
  return (
    <>
      <Seo title="Engineering Document Library" description="Versioned public review editions of 1DevTeam engineering methods and continuity practices." path="/library" />
      <PageHero eyebrow="Engineering library" title="Methods, working documents and review editions" description="Read and download versioned public engineering documents. Each edition identifies the source methodology and its maturity; publication does not imply scientific validation or production readiness.">
        <Button asChild variant="outline"><Link to="/method">Explore the methodology</Link></Button>
      </PageHero>
      <section className="section-pad">
        <div className="container-site grid gap-6 md:grid-cols-2">
          {latest.map((entry) => (
            <article key={entry.slug} className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-6">
              <p className="text-sm font-semibold text-[var(--brand)]">{entry.status}</p>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight">{entry.title}</h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--text-muted)]">{entry.summary}</p>
              <p className="mt-3 text-sm text-[var(--text-muted)]">{entry.sourceVersion} · Public edition {entry.edition}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button asChild><Link to={`/library/${entry.slug}`} aria-label={`Read ${entry.title}`}>Read online</Link></Button>
                <Button asChild variant="outline"><a href={`/documents/${entry.slug}/${entry.edition}.md`} download>Download Markdown</a></Button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
