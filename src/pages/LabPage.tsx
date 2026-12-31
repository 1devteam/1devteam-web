import { Link } from 'react-router-dom'
import { ArrowRight, Braces, GitBranch, Network, ScanLine } from 'lucide-react'
import { Seo } from '@/components/shared/Seo'
import { siteConfig } from '@/data/site'

const tools = [
  {number:'01',category:'Structural reconstruction',name:'G.R.A.F.T.+',description:'Map the architecture of a repository at a pinned revision. Inspect dependencies, contracts, evidence and unresolved boundaries, then take the fact pack into your engineering work.',route:'/graft',launch:'Open GRAFT+',docs:'/library/graft-plus/v1',docLabel:'Read the GRAFT+ guide',output:'Source map and fact pack',icon:Network,surface:'border-cyan-500/40 bg-[#10252f]',accent:'text-cyan-300',badge:'bg-cyan-300 text-[#08252f]',action:'bg-cyan-300 text-[#08252f] hover:bg-cyan-200'},
  {number:'02',category:'Engineering workspace',name:'TGSE',description:'Define a change, compare baseline and candidate, review GRAFT evidence and Shadow observations, and retain a traceable qualification record.',route:'/tgse',launch:'Open TGSE',docs:'/library/tgse/v1',docLabel:'Read the TGSE method',output:'Project charter and evidence comparison',icon:GitBranch,surface:'border-violet-500/40 bg-[#211b3d]',accent:'text-violet-300',badge:'bg-violet-300 text-[#24153d]',action:'bg-violet-300 text-[#24153d] hover:bg-violet-200'},
] as const

const actionClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white'
const outlineClass = actionClass + ' border border-slate-500 bg-[#17203b] text-white hover:bg-[#263253]'

function LabGraph() {
  return <figure className="min-w-0 rounded-2xl border border-[#344466] bg-[#101932] p-3 shadow-2xl shadow-violet-950/20 sm:p-5">
    <div className="flex items-center justify-between gap-3 border-b border-[#344466] pb-3">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-200"><Network className="h-4 w-4" aria-hidden/> Engineering map</p>
      <span className="text-xs text-slate-300">Illustration</span>
    </div>
    <svg aria-hidden="true" viewBox="0 0 400 248" className="mx-auto block w-full max-w-[440px]">
      <defs><pattern id="lab-grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#435577"/></pattern><linearGradient id="lab-flow" x1="0" x2="1"><stop stopColor="#67e8f9"/><stop offset="1" stopColor="#c4b5fd"/></linearGradient></defs>
      <rect x="0" y="14" width="400" height="220" rx="12" fill="url(#lab-grid)"/>
      <g fill="none" stroke="#53718e" strokeWidth="1.5"><path d="M45 68L130 96 45 178M130 96L130 165M45 68L130 165M130 165L200 130M130 96L200 130M200 130L270 62 354 95M200 130L270 188 354 165M270 62L354 165M270 188L354 95"/></g>
      <g fill="none" stroke="url(#lab-flow)" strokeWidth="3" strokeLinecap="round"><path d="M45 68L130 96 200 130 270 188 354 165"/><path d="M200 130L270 62 354 95"/></g>
      {[ [45,68],[45,178],[130,96],[130,165] ].map(([cx,cy])=><g key={cx+':'+cy}><circle cx={cx} cy={cy} r="17" fill="#164e63" opacity=".65"/><circle cx={cx} cy={cy} r="7" fill="#67e8f9"/></g>)}
      {[ [270,62],[270,188],[354,95],[354,165] ].map(([cx,cy])=><g key={cx+':'+cy}><circle cx={cx} cy={cy} r="17" fill="#533b81" opacity=".75"/><circle cx={cx} cy={cy} r="7" fill="#c4b5fd"/></g>)}
      <circle cx="200" cy="130" r="30" fill="#173449" stroke="#4c7897" strokeWidth="1.5"/><circle cx="200" cy="130" r="19" fill="#0c2035" stroke="#f9a8d4" strokeWidth="2"/><circle cx="200" cy="130" r="6" fill="#f9a8d4"/>
      <g fontFamily="monospace" fontSize="10" fontWeight="600"><text x="45" y="37" textAnchor="middle" fill="#a5f3fc">SOURCE</text><text x="200" y="91" textAnchor="middle" fill="#fbcfe8">EVIDENCE</text><text x="354" y="211" textAnchor="middle" fill="#ddd6fe">RESULT</text></g>
    </svg>
    <figcaption className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[#344466] pt-3 text-xs text-slate-200">
      <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-cyan-300"/> Structure</span>
      <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-pink-300"/> Evidence</span>
      <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-violet-300"/> Qualification</span>
    </figcaption>
  </figure>
}

export function LabPage() {
  return <div className="bg-[#080e20] text-slate-100">
    <Seo path="/lab" title="Engineering Lab" description="Use 1DevTeam engineering tools in one workspace: G.R.A.F.T.+ structural reconstruction and TGSE trace-grounded qualification."/>
    <section className="border-b border-[#344466] bg-[radial-gradient(ellipse_at_top_right,#36275c_0%,#16223f_42%,#091323_85%)]">
      <div className="container-site grid items-center gap-8 py-12 md:py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">1DevTeam / Engineering Lab</p><span className="rounded-full border border-[#55768b] bg-[#10283a] px-3 py-1 text-xs font-semibold text-cyan-100">Open evaluation</span></div>
          <h1 className="mt-5 text-balance text-5xl font-semibold tracking-tight text-white md:text-7xl">The Lab.</h1>
          <p className="mt-3 text-xl font-medium leading-snug text-violet-200 sm:text-2xl">See the structure. Trace the behavior. Build with evidence.</p>
          <p className="mt-4 max-w-xl leading-relaxed text-slate-200">Explore practical tools born from our research. Inspect real software, reconstruct its architecture, and qualify what changes before you ship.</p>
          <div className="mt-7 flex flex-wrap gap-3"><a href="#lab-tools" className={actionClass+' bg-cyan-300 text-[#08252f] hover:bg-cyan-200'}>Explore tools <ArrowRight className="h-4 w-4" aria-hidden/></a><Link className={outlineClass} to="/research">Explore R&amp;D</Link></div>
        </div>
        <LabGraph/>
      </div>
    </section>
    <section id="lab-tools" className="section-pad scroll-mt-20"><div className="container-site">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Toolbox</p><h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">Choose your starting point</h2></div><p className="max-w-md text-sm leading-relaxed text-slate-300">Tools available to evaluate now. Project evidence is browser-local; isolated execution requires the separately installed runner.</p></div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">{tools.map(tool=><article key={tool.name} className={'flex min-w-0 flex-col rounded-2xl border p-6 md:p-8 '+tool.surface}>
        <div className="flex items-center justify-between gap-3"><span className={'font-mono text-sm '+tool.accent}>{tool.number} / {tool.category}</span><span className={'shrink-0 rounded-full px-3 py-1 text-xs font-semibold '+tool.badge}>Available</span></div>
        <tool.icon className={'mt-6 h-11 w-11 '+tool.accent} strokeWidth={1.5} aria-hidden/>
        <h3 className="mt-4 text-3xl font-semibold tracking-tight text-white">{tool.name}</h3><p className="mt-3 flex-1 text-base leading-relaxed text-slate-200">{tool.description}</p>
        <p className="mt-5 border-t border-slate-600 pt-4 text-xs text-slate-300">Output: <span className="font-medium text-white">{tool.output}</span></p>
        <div className="mt-5 flex flex-wrap items-center gap-3"><Link className={actionClass+' '+tool.action} to={tool.route}>{tool.launch}<ArrowRight className="h-4 w-4" aria-hidden/></Link><Link className={'text-sm font-semibold underline underline-offset-4 '+tool.accent} to={tool.docs}>{tool.docLabel}</Link></div>
      </article>)}</div>
    </div></section>
    <section className="border-y border-[#344466] bg-[#101932] py-10"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-pink-300">One engineering flow</p><h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">From structure to a justified change</h2>
      <ol className="mt-5 grid gap-4 sm:grid-cols-3">{[
        {n:'01',title:'Reconstruct',body:'Use GRAFT+ to produce a factual map at a specific revision.',icon:Braces,accent:'text-cyan-300'},
        {n:'02',title:'Compare',body:'Bring structural evidence into TGSE; define and run comparable scenarios.',icon:GitBranch,accent:'text-violet-300'},
        {n:'03',title:'Review',body:'Inspect verified observations, disagreements and remaining gaps before release.',icon:ScanLine,accent:'text-pink-300'},
      ].map(step=><li className="min-w-0 rounded-xl border border-[#344466] bg-[#0b1328] p-5" key={step.n}><div className={'flex items-center justify-between '+step.accent}><step.icon className="h-6 w-6" aria-hidden/><p className="font-mono text-xs">{step.n}</p></div><h3 className="mt-4 font-semibold text-white">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-300">{step.body}</p></li>)}</ol>
      <Link to="/library" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-cyan-200 underline underline-offset-4">Open the Library <ArrowRight className="h-4 w-4" aria-hidden/></Link>
    </div></section>
    <section className="section-pad"><div className="container-site grid gap-5 lg:grid-cols-2">
      <article className="rounded-2xl border border-[#344466] bg-[#101932] p-6"><p className="text-xs font-semibold uppercase tracking-wider text-violet-300">Lab accounts · planned</p><h2 className="mt-2 text-2xl font-semibold text-white">Your own workspace</h2><p className="mt-3 text-slate-200">The direction is one customer account for saved projects, private evidence and access to paid capabilities. Today, evaluation is open and the workspace stays in your browser. Account sign-in, synchronization and billing are not yet available.</p></article>
      <article className="rounded-2xl border border-violet-500/40 bg-[#211b3d] p-6"><p className="text-xs font-semibold uppercase tracking-wider text-violet-300">Managed engineering</p><h2 className="mt-2 text-2xl font-semibold text-white">Need a change qualified?</h2><p className="mt-3 text-slate-200">Start with one small software change and agree on behavior, candidate revision and independent acceptance examples. Request a scope and quote for evidence-backed engineering.</p><a className={actionClass+' mt-5 bg-violet-300 text-[#24153d] hover:bg-violet-200'} href={`mailto:${siteConfig.email}?subject=TGSE%20change%20qualification%20quote`}>Get a quote for one change</a><p className="mt-2 text-xs text-slate-300">Opens an email draft. No automatic payment or commitment.</p></article>
    </div></section>
  </div>
}
