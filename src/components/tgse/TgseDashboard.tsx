import { useEffect, useRef, useState } from 'react'
import { LocalRunner } from './LocalRunner'
import { Link } from 'react-router-dom'
import type { TgseView } from '@/lib/tgse/views'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { assess, emptyCharter, readPacket, sameRunDefinition, type Charter } from '@/lib/tgse/workbench'
import { bindRun, emptyWorkspace, fileDigest, putGraft, putProject, putRun, readGraft, readRun, readWorkspace, summarize, workspaceJson, WORKSPACE_KEY, type Run, type Side, type Workspace } from '@/lib/tgse/dashboard'
import referenceRaw from '@/lib/tgse/reference-run.json'
import referencePacket from '@/lib/tgse/reference-packet.json'

const reference = readRun(JSON.stringify(referenceRaw))
const referenceCharter = readPacket(JSON.stringify(referencePacket))
const referenceSummary = summarize(reference)
const panel = 'min-w-0 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-strong)] p-5 md:p-6'
const subtext = 'text-sm text-[var(--text-muted)]'
const heading = 'text-lg font-semibold tracking-tight'
const formatDate = (s:string|null)=>s ? new Date(s).toISOString().replace('T',' ').slice(0,16)+' UTC' : 'Not recorded'
const short = (s:string|undefined)=>s?s.slice(0,12):'Not recorded'
function downloadJson(filename:string,raw:string) {
  const url=URL.createObjectURL(new Blob([raw+'\n'],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=filename;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function Metric({label,value,detail}:{label:string,value:string|number,detail:string}) {
  return <div className={panel}><p className="text-sm font-medium text-[var(--text-muted)]">{label}</p><p className="mt-2 break-words text-3xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{detail}</p></div>
}
function SideResult({label,side}:{label:string,side?:Side}) {
  return <div className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3">
    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
    <p className={`mt-1 font-semibold ${side?.outcome==='pass'?'text-[var(--success)]':side?.outcome==='fail'?'text-[var(--danger)]':'text-[var(--text)]'}`}>{side ? side.outcome==='unrun'?'Held / not run':side.outcome.toUpperCase():'Missing observation'}</p>
    {side&&<p className="mt-1 break-words text-xs text-[var(--text-muted)]">Exit {side.exit_code} · {side.elapsed_seconds.toFixed(3)}s · Shadow {side.shadow_complete?'complete':'incomplete'} ({side.shadow_segments} segments){side.hold?` · ${side.hold}`:''}</p>}
  </div>
}
function RunDetail({run,charter}:{run:Run,charter?:Charter}) {
  const m=summarize(run)
  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Paired',m.pairs+'/'+run.results.length],['Improved',m.improvements],['Regressions',m.regressions],['Shadow segments',m.segments]].map(([label,v])=><div key={label} className="rounded-[var(--radius-sm)] bg-[var(--surface)] p-3"><p className="text-xs text-[var(--text-muted)]">{label}</p><p className="mt-1 text-xl font-semibold">{v}</p></div>)}</div>
    <p className={subtext}>Candidate failures: {m.candidateFailures}. Complete Shadow observations: {m.completeSides}/{m.observedSides}. A completed run is not an approval to promote.</p>
    <div className="grid gap-2 sm:grid-cols-2 text-xs text-[var(--text-muted)]">
      <span>Baseline <code className="break-all">{short(run.sources?.baseline.commit)}</code></span><span>Candidate <code className="break-all">{short(run.sources?.candidate.commit)}</code></span>
      <span>Engine Docker {run.engine}</span><span>Started {formatDate(run.started_at)}</span>
      <span className="sm:col-span-2 break-all">Run ID: {run.run}</span>
    </div>
    {run.hold&&<p className="rounded border border-[var(--warning)] bg-[var(--surface-strong)] p-3 text-sm text-[var(--warning)]">Run held: {run.hold}</p>}
    {run.results.map(row=><div key={row.id} className="rounded-[var(--radius-sm)] border border-[var(--border)] p-3">
      <p className="font-semibold text-sm">{charter?.scenarios.find(s=>s.id===row.id)?.name||`Scenario ${row.id}`}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2"><SideResult label="Baseline" side={row.baseline}/><SideResult label="Candidate" side={row.candidate}/></div>
      {row.first_observed_line_difference&&<div className="mt-3 border-l-2 border-[var(--brand)] pl-3 text-xs leading-relaxed"><p className="font-semibold">First observed statement difference</p>{(['baseline','candidate'] as const).map(role=>{const found=row.first_observed_line_difference?.[role];return <p key={role} className="mt-1 break-all text-[var(--text-muted)]">{role}: {found?`${found.owner}:${found.line} · ${found.operation}`:'No matching statement'}</p>})}<p className="mt-1 text-[var(--text-muted)]">Observation, not an independent causal proof.</p></div>}
    </div>)}
  </div>
}

export function TgseDashboard({charter,activeId,onOpen,onEdit,view}:{charter:Charter,activeId:string|null,onOpen:(charter:Charter,id:string|null)=>void,onEdit:()=>void,view:TgseView}) {
  const [workspace,setWorkspace]=useState<Workspace>(emptyWorkspace)
  const ref=useRef(workspace)
  const invalidBackup=useRef<string|null>(null)
  const [message,setMessage]=useState('')
  const [ready,setReady]=useState(false)
  const [expanded,setExpanded]=useState<string|null>(null)
  const [service,setService]=useState<{state:'checking'|'online'|'unavailable';tools:string[]}>({state:'checking',tools:[]})
  const request=useRef<AbortController|null>(null)
  async function checkService() {
    request.current?.abort()
    const controller=new AbortController();request.current=controller
    setService({state:'checking',tools:[]})
    const timeout=setTimeout(()=>controller.abort(),7000)
    try {
      const resp=await fetch('/tgse/mcp',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),cache:'no-store',signal:controller.signal})
      if(!resp.ok) throw new Error('Service unavailable')
      const result=await resp.json() as {result?:{tools?:{name?:string}[]}}
      if(!Array.isArray(result.result?.tools)||!result.result.tools.every(t=>typeof t.name==='string')) throw new Error('Invalid discovery response')
      if(request.current===controller) setService({state:'online',tools:result.result.tools.map(t=>t.name!)})
    } catch { if(request.current===controller) setService({state:'unavailable',tools:[]}) }
    finally { clearTimeout(timeout) }
  }
  useEffect(()=>{
    try {
      const raw=localStorage.getItem(WORKSPACE_KEY)
      if(raw) {invalidBackup.current=raw;ref.current=readWorkspace(raw);setWorkspace(ref.current);invalidBackup.current=null}
    } catch {setMessage('Saved workspace could not be opened. Export the original backup or restore a valid workspace before saving.')}
    setReady(true)
    void checkService()
    return ()=>{request.current?.abort();request.current=null}
  },[])
  function commit(w:Workspace,replace=false) {
    if(invalidBackup.current!==null&&!replace) throw new Error("Existing workspace could not be read. Export or restore it before saving.")
    const raw=workspaceJson(w)
    localStorage.setItem(WORKSPACE_KEY,raw)
    ref.current=w
    invalidBackup.current=null
    setWorkspace(w)
  }
  function saveProject() {
    try {
      const id=activeId||crypto.randomUUID()
      commit(putProject(ref.current,{id,charter,updatedAt:new Date().toISOString()}))
      onOpen(charter,id);setMessage('Project saved in this browser.')
    } catch(err) {setMessage(err instanceof Error?err.message:'Could not save the project.')}
  }
  const existing = workspace.projects.find(p=>p.id===activeId)
  const dirty=JSON.stringify(existing?.charter??emptyCharter())!==JSON.stringify(charter)
  function openProject(p:Charter,id:string|null) {
    if(dirty&&!window.confirm('Open another project? Unsaved changes in the current charter will be replaced.')) return
    onOpen(p,id);setMessage(id?'Saved project opened.':'New project opened.')
    onEdit()
  }
  async function importRun(files:FileList|null) {
    if(!files?.length) return
    try {
      if(files.length>2) throw new Error('Choose run.json and optionally its matching packet.json.')
      let runRaw:string|undefined, packetRaw:string|undefined
      for(const file of Array.from(files)) {
        if(file.size>1_000_000) throw new Error('Choose evidence manifests smaller than 1 MB.')
        const raw=await file.text(),schema=(JSON.parse(raw) as {schema?:string})?.schema
        if(schema==='1devteam.tgse.local-run.v1'&&!runRaw) runRaw=raw
        else if(schema==='1devteam.tgse.workbench.v1'&&!packetRaw) packetRaw=raw
        else throw new Error('Choose one run manifest and at most one TGSE project packet.')
      }
      if(!runRaw) throw new Error('Select the runner run.json file.')
      const report=readRun(runRaw),digest=await fileDigest(runRaw),importedAt=new Date().toISOString()
      let w=putRun(ref.current,{report,digest,importedAt})
      if(packetRaw) {
        const imported=bindRun(report,readPacket(packetRaw))
        const match=w.projects.find(p=>p.charter.project===imported.project&&p.charter.baseline===imported.baseline&&p.charter.candidate===imported.candidate&&JSON.stringify(p.charter)===JSON.stringify(imported))
        if(!match) w=putProject(w,{id:crypto.randomUUID(),charter:imported,updatedAt:importedAt})
      }
      commit(w);setExpanded(report.run);setMessage(packetRaw?'Run and matching project packet saved locally.':'Run manifest saved locally.')
    } catch(err){setMessage(err instanceof Error?err.message:'Could not import the run.')}
  }
  async function reconcileLocalRun(raw: string, packetRaw?: string) {
    const report = readRun(raw)
    const digest = await fileDigest(raw)
    const importedAt = new Date().toISOString()
    let next = putRun(ref.current, {report, digest, importedAt})
    if (packetRaw && report.sources) {
      const observed = bindRun(report, readPacket(packetRaw))
      const matches = next.projects.filter(project => sameRunDefinition(project.charter, observed))
      if (matches.length === 1) {
        const project = matches[0]
        const reconciled = {...observed, residuals: project.charter.residuals}
        next = putProject(next, {...project, charter: reconciled, updatedAt: importedAt})
        commit(next)
        if (activeId === project.id && !dirty) onOpen(reconciled, project.id)
      } else {
        commit(next)
      }
    } else {
      commit(next)
    }
    setExpanded(report.run)
    setMessage('Local run evidence saved.')
  }
  async function importGraft(file:File|undefined) {
    if(!file)return
    try {
      if(file.size>1_000_000) throw new Error('GRAFT evidence exceeds 1 MB. Use a smaller evidence pack.')
      const raw=await file.text(),digest=await fileDigest(raw)
      const summary=readGraft(raw,digest,new Date().toISOString())
      if(ref.current.grafts.some(g=>g.digest===digest)){setMessage('That GRAFT evidence is already in your workspace.');return}
      commit(putGraft(ref.current,summary))
      setMessage('GRAFT evidence summary saved locally.')
    } catch(err){setMessage(err instanceof Error?err.message:'Could not import GRAFT evidence.')}
  }
  async function restore(file:File|undefined) {
    if(!file)return
    try {
      if(file.size>1_500_000) throw new Error('Workspace backup exceeds 1.5 MB.')
      const w=readWorkspace(await file.text())
      if(!window.confirm('Replace saved browser workspace with this backup? This does not modify any server files.')) return
      commit(w,true);onOpen(emptyCharter(),null);setExpanded(null);setMessage('Workspace backup restored locally.')
    } catch(err){setMessage(err instanceof Error?err.message:'Could not restore the workspace.')}
  }
  const failures=workspace.runs.reduce((n,r)=>n+summarize(r.report).candidateFailures,0)
  return <section id="dashboard" hidden={!["dashboard","tgse-projects","tgse-runs","tgse-graft"].includes(view)} className="border-y border-[var(--border)] bg-[var(--surface)] py-8 md:py-12"><div className="container-site space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">TGSE workspace</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">{view==="tgse-projects"?"Projects":view==="tgse-runs"?"Simulation runs":view==="tgse-graft"?"Structural evidence":"Overview"}</h2></div>

    </div>
    <div hidden={view!=="dashboard"} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="MCP connection" value={service.state==='online'?'Online':service.state==='checking'?'Checking':'Unavailable'} detail={service.state==='online'?`${service.tools.length} hosted tools discovered`:'Live discovery from this browser'}/>
      <Metric label="Saved projects" value={workspace.projects.length} detail="Stored on this browser only"/>
      <Metric label="Imported runs" value={workspace.runs.length} detail="Local runner manifests, not sample runs"/>
      <Metric label="Candidate failures" value={failures} detail="Across imported observations"/>
    </div>
    <div hidden={view!=="dashboard"&&view!=="tgse-projects"} className="grid gap-5">
      <div id="tgse-projects" hidden={view!=="tgse-projects"} className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className={heading}>Projects</h3><Button type="button" size="sm" variant="outline" onClick={()=>openProject(emptyCharter(),null)}>New project</Button></div>
        <p className={`mt-2 ${subtext}`}>Edit and export the charter in the workbench. Save it here to reopen it later.</p>
        <div className="mt-4 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-3">
          <p className="text-xs font-medium uppercase text-[var(--text-muted)]">Current workbench</p><p className="mt-1 break-words font-semibold">{charter.project||'Untitled project'}</p><p className="text-xs text-[var(--text-muted)]">{dirty?'Unsaved changes':activeId?'Saved':'Not saved'}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" disabled={!ready||!charter.project.trim()} onClick={saveProject}>Save current project</Button><Button asChild size="sm" variant="outline"><Link to="/tgse#workbench">Edit charter</Link></Button></div>
        </div>
        {!workspace.projects.length?<p className={`mt-4 ${subtext}`}>No saved projects. Start with a real project or import a runner packet.</p>:<ul className="mt-4 divide-y divide-[var(--border)]">{workspace.projects.map(p=><li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div className="min-w-0 grow"><p className="break-words font-medium">{p.charter.project}</p><p className="break-all text-xs text-[var(--text-muted)]">{short(p.charter.baseline)} → {short(p.charter.candidate)} · {assess(p.charter).comparable}/{p.charter.scenarios.length} paired</p></div><div className="flex gap-1"><Button type="button" variant="outline" size="sm" onClick={()=>openProject(p.charter,p.id)}>Open<span className="sr-only"> {p.charter.project}</span></Button><Button type="button" variant="ghost" size="sm" onClick={()=>{if(window.confirm('Remove this saved project from this browser?'))try{commit({...ref.current,projects:ref.current.projects.filter(x=>x.id!==p.id)});if(activeId===p.id)onOpen(charter,null);setMessage('Saved project removed.')}catch(e){setMessage(String(e))}}}>Remove<span className="sr-only"> {p.charter.project}</span></Button></div></li>)}</ul>}
      </div>
      <div hidden={view!=="dashboard"} className={panel}>
        <h3 className={heading}>Connected mechanisms</h3>
        <p className={`mt-2 ${subtext}`}>Public service and operator-owned execution remain separate.</p>
        <ul className="mt-4 divide-y divide-[var(--border)] text-sm">
          <li className="flex flex-wrap justify-between gap-2 py-3"><div><p className="font-semibold">TGSE MCP</p><p className="text-xs text-[var(--text-muted)]">{service.state==='online'?service.tools.join(', '):'Live discovery not available yet'}</p></div><Button type="button" size="sm" variant="outline" onClick={()=>void checkService()}>Check connection</Button></li>
          <li className="flex flex-wrap justify-between gap-2 py-3"><div><p className="font-semibold">G.R.A.F.T.+</p><p className="text-xs text-[var(--text-muted)]">Reconstruct source structure</p></div><Button asChild size="sm" variant="outline"><Link to="/graft">Open GRAFT+</Link></Button></li>
          <li className="flex flex-wrap justify-between gap-2 py-3"><div><p className="font-semibold">Shadow / Python runner</p><p className="text-xs text-[var(--text-muted)]">Operator-owned Docker; not remotely connected</p></div><Button asChild size="sm" variant="outline"><a href="https://github.com/1devteam/1devteam-web/tree/main/tools/tgse-runner">Runner setup</a></Button></li>
        </ul>
        <div className="mt-3 rounded-[var(--radius-sm)] bg-[var(--surface)] p-3"><p className="text-xs font-medium text-[var(--text-muted)]">Connect Codex to the public service</p><code className="mt-1 block break-all text-xs">codex mcp add tgse --url https://1devteam.com/tgse/mcp</code></div>
      </div>
    </div>
    <section id="tgse-runs" hidden={view!=="tgse-runs"} className={panel}>
      <h3 className={heading}>Simulation runs</h3><p className={`mt-2 ${subtext}`}>Import actual runner output from your evidence folder. Pair run.json with packet.json to preserve the project and reported results. Files stay here; no code is executed on the website.</p>
      <LocalRunner projects={workspace.projects} onEvidence={reconcileLocalRun} onSaveApproved={approved => {
        const id = crypto.randomUUID()
        commit(putProject(ref.current, {id, charter: approved, updatedAt: new Date().toISOString()}))
        setMessage('Approved charter saved in this browser.')
        return id
      }}/>
      <div className="mt-4 max-w-xl"><Label htmlFor="tgse-run-import">Import run.json + optional packet.json</Label><Input id="tgse-run-import" type="file" accept=".json,application/json" multiple className="mt-2" disabled={!ready} onChange={e=>{void importRun(e.target.files);e.target.value=''}}/></div>
      {!workspace.runs.length?<p className={`mt-5 ${subtext}`}>No imported runs. The reference qualification below is separate from your workspace.</p>:<div className="mt-5 space-y-3">{workspace.runs.map(entry=>{const r=entry.report,m=summarize(r);return <article key={r.run} className="rounded-[var(--radius-sm)] border border-[var(--border)] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold">{r.project||'Unnamed runner project'}</p><p className="text-xs text-[var(--text-muted)]">{r.state} · {m.pairs} paired · {m.improvements} improved · {formatDate(r.completed_at||r.started_at)}</p><p className="mt-1 text-xs text-[var(--text-muted)]">Browser-imported evidence, not independently authenticated</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" type="button" aria-expanded={expanded===r.run} onClick={()=>setExpanded(expanded===r.run?null:r.run)}>{expanded===r.run?'Hide details':'View evidence'}<span className="sr-only"> {r.run}</span></Button><Button size="sm" variant="ghost" type="button" onClick={()=>{if(window.confirm('Remove saved run evidence from this browser?'))try{commit({...ref.current,runs:ref.current.runs.filter(x=>x.report.run!==r.run)});setMessage('Local run removed.')}catch(e){setMessage(String(e))}}}>Remove<span className="sr-only"> {r.run}</span></Button></div></div>{expanded===r.run&&<div className="mt-4"><RunDetail run={r} charter={workspace.projects.find(p=>{try{bindRun(r,p.charter);return true}catch{return false}})?.charter}/><p className="mt-3 break-all text-xs text-[var(--text-muted)]">Imported file SHA-256: {entry.digest}</p></div>}</article>})}</div>}
    </section>
    <div hidden={view!=="tgse-graft"&&view!=="tgse-projects"} className="grid gap-5">
      <section id="tgse-graft" hidden={view!=="tgse-graft"} className={panel}><h3 className={heading}>Structural evidence</h3><p className={`mt-2 ${subtext}`}>Use GRAFT+ for source reconstruction. Import its JSON evidence pack or MCP result to retain a graph summary, not source contents.</p><div className="mt-4"><Label htmlFor="tgse-graft-import">Import GRAFT+ result JSON</Label><Input id="tgse-graft-import" className="mt-2" type="file" accept=".json,application/json" disabled={!ready} onChange={e=>{void importGraft(e.target.files?.[0]);e.target.value=''}}/></div>
        {!workspace.grafts.length?<p className={`mt-3 ${subtext}`}>No imported structural evidence.</p>:<ul className="mt-4 divide-y divide-[var(--border)]">{workspace.grafts.map(g=><li className="py-3" key={g.digest}><p className="break-words font-medium">{g.project}</p><p className={subtext}>{g.nodes} nodes · {g.edges} edges · instrument integrity only</p><p className="break-all text-xs text-[var(--text-muted)]">{g.revision}</p><Button type="button" size="sm" variant="ghost" onClick={()=>{if(window.confirm('Remove this structural summary from this browser?'))try{commit({...ref.current,grafts:ref.current.grafts.filter(x=>x.digest!==g.digest)});setMessage('Summary removed.')}catch(e){setMessage(String(e))}}}>Remove<span className="sr-only"> {g.project}</span></Button></li>)}</ul>}
      </section>
      <section hidden={view!=="tgse-projects"} className={panel}><h3 className={heading}>Workspace storage</h3><p className={`mt-2 ${subtext}`}>Your saved projects, imported run summaries and graph summaries stay in this browser. They're not synced to an account or uploaded. Export a backup before clearing site data or switching computers. Do not store credentials here.</p><Button type="button" className="mt-4" variant="outline" disabled={!ready} onClick={()=>{downloadJson('tgse-workspace.json',invalidBackup.current??workspaceJson(ref.current));setMessage('Workspace backup downloaded.')}}>Export workspace backup</Button><div className="mt-4"><Label htmlFor="tgse-workspace-restore">Restore workspace backup (replaces local workspace)</Label><Input id="tgse-workspace-restore" className="mt-2" type="file" accept=".json,application/json" disabled={!ready} onChange={e=>{void restore(e.target.files?.[0]);e.target.value=''}} /></div></section>
    </div>
    <p className="min-h-5 break-words text-sm" role="status" aria-live="polite">{message}</p>
    <section hidden={view!=="dashboard"} className={panel}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">Public reference qualification · not your project data</p><h3 className="mt-1 text-xl font-semibold">ItsDangerous historical comparison</h3><p className={`mt-2 ${subtext}`}>Actual GitHub CI run: {formatDate(reference.completed_at)}. Two pinned revisions, independent witnesses, real Docker and Shadow evidence.</p></div><Button asChild variant="outline" size="sm"><a href="https://github.com/1devteam/1devteam-web/actions/runs/52872776092">Inspect CI evidence</a></Button></div>
      <p className="mt-3 font-medium text-sm">{referenceSummary.improvements} improvement · {referenceSummary.regressions} regressions · {referenceSummary.segments} Shadow segments</p>
      <details className="mt-4"><summary className="cursor-pointer font-medium text-sm">View qualified reference evidence</summary><div className="mt-4"><RunDetail run={reference} charter={referenceCharter}/><p className="mt-4 text-sm text-[var(--text-muted)]">GRAFT+ separately reconstructed four public source files for each revision: 22 nodes and 33 edges each; instrument integrity passed. This is focused historical evidence, not whole-repository or production certification.</p></div></details>
    </section>
  </div></section>
}
