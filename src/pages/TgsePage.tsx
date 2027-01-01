import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { tgseView } from '@/lib/tgse/views'
import { TgseDashboard } from '@/components/tgse/TgseDashboard'
import { Seo } from '@/components/shared/Seo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { assess, changeCharter, changeScenario, emptyCharter, makePacket, newScenario, outcomes, readPacket, type Charter, type Outcome, type Scenario } from '@/lib/tgse/workbench'
import { siteConfig } from '@/data/site'

const fields = [
  ['project','Project','Repository or project name'],
  ['baseline','Baseline revision','Commit SHA or artifact'],
  ['candidate','Candidate revision','Commit SHA or artifact'],
  ['objective','Desired behavior','What must improve?'],
  ['constraints','Constraints','Preserved invariants and restrictions'],
  ['structure','Structural evidence','GRAFT+ pack, owners, contracts and dependencies'],
  ['residuals','Limitations','Unresolved or untested behavior'],
] as const
const stages = [
  ['01','Reconstruct','Map owners, dependencies and contracts with GRAFT+.'],
  ['02','Define','Define the objective, constraints and acceptance scenarios.'],
  ['03','Simulate','Compare isolated candidates; observe execution with Shadow.'],
  ['04','Reconcile','Correct the responsible mechanism and preserve failures.'],
  ['05','Realize','Verify real behavior and preserve rollback evidence.'],
] as const
const selectClass = 'min-h-11 w-full rounded-[var(--radius-sm)] border border-[var(--border-control)] bg-[var(--field-bg)] px-3 text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--brand-bright)]'

export function TgsePage() {
  const view=tgseView(useLocation().hash)
  const navigate=useNavigate()
  const [charter,setCharter] = useState<Charter>(emptyCharter)
  const [message,setMessage] = useState('')
  const [activeProjectId,setActiveProjectId] = useState<string|null>(null)
  const result = assess(charter)
  function updateScenario(id:number, update:Partial<Scenario>) { setCharter(c=>({...c,scenarios:c.scenarios.map(s=>s.id===id?changeScenario(s,update):s)})) }
  function download() {
    const blob = new Blob([JSON.stringify(makePacket(charter),null,2)+'\n'],{type:'application/json'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'tgse-project-packet.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
    setMessage('Packet downloaded. Keep internal evidence private.')
  }
  async function importPacket(file:File|undefined) {
    if (!file) return
    try {
      if (file.size > 3_000_000) throw new Error('Choose a TGSE packet smaller than 3 MB.')
      setCharter(readPacket(await file.text()))
      setActiveProjectId(null)
      setMessage('Packet opened locally; comparison recalculated.')
    } catch (err) { setMessage(err instanceof Error?err.message:'Could not read project packet.') }
  }
  return <>
    <Seo title="TGSE Engineering Service" description="Trace-grounded engineering for difficult software changes. Use the TGSE workbench or request managed reconstruction, simulation and implementation from 1DevTeam." path="/tgse" />
    <section className="border-b border-[var(--border)] bg-[#101932] py-6 md:py-9"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">1DevTeam · Trace-Grounded Structural Engineering</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-5xl">TGSE Dashboard</h1>
      <p className="mt-3 max-w-3xl text-[var(--text-muted)]">Manage engineering projects, compare real local run evidence, inspect structural and runtime observations, and prepare reversible changes.</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-lime-200">Engineering workspace · local evidence</p>
    </div></section>
    <TgseDashboard view={view} charter={charter} activeId={activeProjectId} onOpen={(c,id)=>{setCharter(c);setActiveProjectId(id)}} onEdit={()=>navigate("/tgse#workbench")} />
    <section id="tgse-method" hidden={view!=="tgse-method"} className="section-pad"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Engineering process</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-tight">From system to verified change</h2>
      <ol className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">{stages.map(([n,title,body])=><li key={n} className="border-t-2 border-[var(--border-control)] pt-4"><span className="font-mono text-sm text-[var(--brand)]">{n}</span><h3 className="mt-2 text-xl font-semibold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{body}</p></li>)}</ol>
      <div className="mt-8 flex flex-wrap gap-3"><Button asChild variant="outline"><Link to="/graft">Open G.R.A.F.T.+</Link></Button><Button asChild variant="outline"><Link to="/library/tgse/v1">Read the method</Link></Button><Button asChild variant="outline"><Link to="/library/tgse-plus/v1">Read TGSE+</Link></Button></div>
      <p className="mt-4 text-sm text-[var(--text-muted)]">GRAFT+ maps facts; Shadow observes runtime. Neither grants authority. TGSE is an evolving method, not a correctness guarantee.</p>
    </div></section>
    <section id="workbench" hidden={view!=="workbench"} className="section-pad scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)]"><div className="container-site">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Self-service</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Build a qualification packet</h2>
      <p className="mt-3 max-w-3xl text-[var(--text-muted)]">Compare your own runs, then save the charter in Projects or export it. No hosted execution, independent verification or automatic uploads. Omit secrets.</p>
      <div className="mt-5 max-w-xl"><Label htmlFor="tgse-import">Open a project packet (JSON)</Label><Input id="tgse-import" className="mt-2" type="file" accept=".json,application/json" onChange={e=>{void importPacket(e.target.files?.[0]); e.target.value=''}} /></div>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.40fr)]">
        <div className="space-y-6 min-w-0">
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-strong)] p-5 md:p-7"><h3 className="text-xl font-semibold">1. Define the charter</h3><div className="mt-5 grid gap-4 sm:grid-cols-2">{fields.map(([key,label,placeholder],i)=><div key={key} className={i<3?'space-y-2':'space-y-2 sm:col-span-2'}><Label htmlFor={'tgse-'+key}>{label}</Label>{i<3?<Input maxLength={2000} id={'tgse-'+key} placeholder={placeholder} value={charter[key]} onChange={e=>setCharter(c=>changeCharter(c,key,e.target.value))}/>:<Textarea maxLength={2000} id={'tgse-'+key} rows={3} placeholder={placeholder} value={charter[key]} onChange={e=>setCharter(c=>changeCharter(c,key,e.target.value))}/>}</div>)}</div></div>
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-strong)] p-5 md:p-7"><h3 className="text-xl font-semibold">2. Compare the same scenarios</h3><p className="mt-2 text-sm text-[var(--text-muted)]">Run isolated tests. Export before editing: affected results are cleared.</p>
            {charter.scenarios.map((s,i)=><fieldset key={s.id} className="mt-6 min-w-0 border-t border-[var(--border)] pt-5"><legend className="px-1 font-semibold">Scenario {i+1}</legend><div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium"><span>Scenario name</span><Input maxLength={2000} value={s.name} onChange={e=>updateScenario(s.id,{name:e.target.value})}/></label>
              <label className="space-y-2 text-sm font-medium"><span>Scenario kind</span><select className={selectClass} value={s.kind} onChange={e=>updateScenario(s.id,{kind:e.target.value as Scenario['kind']})}><option value="positive">Positive control</option><option value="failure">Failure or recovery path</option></select></label>
              <label className="sm:col-span-2 space-y-2 text-sm font-medium"><span>Expected behavior</span><Textarea maxLength={2000} rows={2} value={s.expected} onChange={e=>updateScenario(s.id,{expected:e.target.value})}/></label>
              {(['baseline','candidate'] as const).map(role=><div key={role} className="space-y-3"><label className="block space-y-2 text-sm font-medium"><span>{role==='baseline'?'Baseline':'Candidate'} observed result</span><select className={selectClass} value={s[role]} onChange={e=>updateScenario(s.id,{[role]:e.target.value as Outcome})}>{outcomes.map(o=><option key={o} value={o}>{o==='unrun'?'Not run':o==='pass'?'Pass':'Fail'}</option>)}</select></label><label className="block space-y-2 text-sm font-medium"><span>{role==='baseline'?'Baseline':'Candidate'} evidence reference</span><Input maxLength={2000} value={s[role==='baseline'?'baselineEvidence':'candidateEvidence']} onChange={e=>updateScenario(s.id,{[role==='baseline'?'baselineEvidence':'candidateEvidence']:e.target.value})}/></label></div>)}
            </div><Button className="mt-3" type="button" size="sm" variant="ghost" disabled={charter.scenarios.length===1} onClick={()=>setCharter(c=>({...c,scenarios:c.scenarios.filter(row=>row.id!==s.id)}))}>Remove scenario {i+1}</Button></fieldset>)}
            <Button className="mt-4" type="button" variant="outline" disabled={charter.scenarios.length>=40 || Math.max(...charter.scenarios.map(s=>s.id))>=1000000} onClick={()=>setCharter(c=>({...c,scenarios:[...c.scenarios,newScenario(Math.max(...c.scenarios.map(s=>s.id))+1)]}))}>Add scenario</Button>
          </div>
        </div>
        <aside className="space-y-5 min-w-0"><div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-strong)] p-5 md:p-6">
          <h3 className="text-xl font-semibold">3. Review the comparison</h3><p className="mt-3 font-semibold" role="status">{result.status}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">{[['Paired evidence',result.comparable+'/'+result.total],['Improvements',result.improvements],['Regressions',result.regressions],['Missing pairs',result.missing]].map(([label,value])=><div key={label} className="border-t border-[var(--border)] pt-3"><dt className="text-[var(--text-muted)]">{label}</dt><dd className="mt-1 text-2xl font-semibold">{value}</dd></div>)}</dl>
          {result.blockers.length>0&&<ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-[var(--text-muted)]">{result.blockers.map(b=><li key={b}>{b}</li>)}</ul>}
          <p className="mt-5 text-sm text-[var(--text-muted)]">Operator-reported results, not a release verdict.</p>
          <Button type="button" className="mt-5 w-full whitespace-normal" onClick={download}>Download project packet</Button>
          {message&&<p className="mt-3 text-sm break-words" role="status">{message}</p>}
        </div><Link to="/tgse#tgse-projects" className="block rounded-lg border border-[var(--border-control)] p-3 text-sm font-semibold text-lime-200">Save or manage this charter in Projects →</Link></aside>
      </div>
    </div></section>
    <section id="managed" hidden={view!=="managed"} className="section-pad scroll-mt-20 border-t border-[var(--border)]"><div className="container-site grid gap-8 lg:grid-cols-[0.42fr_0.58fr]">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand)]">Managed engineering</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">Need hands-on engineering?</h2><p className="mt-4 text-[var(--text-muted)]">Production access and deployment require separate agreement.</p><Button asChild className="mt-6 whitespace-normal"><a href={`mailto:${siteConfig.email}?subject=TGSE%20engineering%20engagement`}>Request a TGSE engagement</a></Button><p className="mt-3 text-sm text-[var(--text-muted)]">Email draft only. Scope and quote agreed first.</p></div>
      <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">{[
        ['Structural assessment','Ownership and dependency map, findings and repair scope.'],
        ['Simulation and remediation','Reproducible baseline, isolated candidate, observed failures and reviewable change set.'],
        ['Implementation and verification','Approved changes, real runtime checks, limitations and rollback.'],
      ].map(([title,body])=><article key={title} className="py-5"><h3 className="text-xl font-semibold">{title}</h3><p className="mt-2 text-[var(--text-muted)]">{body}</p></article>)}</div>
    </div></section>
  </>
}
