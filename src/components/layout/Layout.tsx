import { Link, Outlet, useLocation } from 'react-router-dom'
import { Header } from './Header'
import { Footer } from './Footer'
import { ScrollToTop } from './ScrollToTop'
import { tgseView, tgseViews } from '@/lib/tgse/views'

const railLink = 'flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-lime-300'
const inactive = 'text-slate-300 hover:bg-[#1e2d49] hover:text-white'
const active = 'bg-[#263c36] text-lime-200'

export function Layout() {
  const {pathname,hash}=useLocation()
  const graft=pathname==='/graft'||pathname.startsWith('/graft/')
  const tgse=pathname==='/tgse'
  const lab=pathname==='/lab'||graft||tgse
  const selectedView=tgseView(hash)
  return (
    <div className={'flex min-h-svh flex-col'+(lab?' lab-theme':'')}>
      <ScrollToTop />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[var(--radius-sm)] focus:bg-[var(--surface)] focus:px-4 focus:py-2 focus:text-[var(--text)] focus:shadow-md">Skip to content</a>
      <Header />
      <div className={lab?'min-w-0 flex-1 xl:grid xl:grid-cols-[13rem_minmax(0,1fr)]':'flex-1'}>
        {lab&&<aside className="min-w-0 border-b border-[var(--border)] bg-[#101932] px-3 py-3 xl:sticky xl:top-16 xl:max-h-[calc(100svh-4rem)] xl:self-start xl:overflow-y-auto xl:border-b-0 xl:border-r xl:p-4">
          <nav aria-label="Lab workspace" className="flex flex-wrap items-center gap-1 xl:flex-col xl:items-stretch">
            <p className="hidden px-3 pb-3 text-xs font-semibold uppercase tracking-widest text-lime-200 xl:block">The Lab</p>
            <Link to="/lab" aria-current={pathname==='/lab'?'page':undefined} className={railLink+' '+(pathname==='/lab'?active:inactive)}>Lab home</Link>
            <Link to="/graft" aria-current={graft?'page':undefined} className={railLink+' '+(graft?active:inactive)}>GRAFT+ workbench</Link>
            <Link to="/tgse" className={railLink+' '+(tgse?active:inactive)}>TGSE workspace</Link>
            {tgse&&<div className="flex basis-full flex-wrap gap-1 border-t border-[#344466] pt-2 xl:flex-col xl:border-t-0 xl:border-l xl:pl-2" aria-label="TGSE views">
              {tgseViews.map(view=><Link key={view.id} to={view.id==='dashboard'?'/tgse':'/tgse#'+view.id} aria-current={selectedView===view.id?'page':undefined} className={railLink+' '+(selectedView===view.id?active:inactive)}>{view.label}</Link>)}
            </div>}
            <div className="hidden w-full border-t border-[#344466] pt-3 xl:block">
              <Link className={railLink+' '+inactive} to="/library">Technical Library</Link>
              <Link className={railLink+' '+inactive} to="/research">Research &amp; development</Link>
            </div>
          </nav>
        </aside>}
        <main id="main" className="min-w-0 flex-1"><Outlet /></main>
      </div>
      <Footer />
    </div>
  )
}
