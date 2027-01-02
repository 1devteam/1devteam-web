import { readPacket, type Charter, type Outcome } from './workbench.ts'

export const WORKSPACE_KEY = '1devteam.tgse.dashboard.v1'
export const MAX_PROJECTS = 20
export const MAX_RUNS = 30
export const MAX_GRAFTS = 20
export const MAX_WORKSPACE_BYTES = 1_500_000

type RecordValue = Record<string, unknown>
const object = (v: unknown): RecordValue => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Expected an evidence object.')
  return v as RecordValue
}
const text = (v: unknown, max = 2000): string => {
  if (typeof v !== 'string' || v.length > max) throw new Error('Invalid evidence text.')
  return v
}
const sha = (v: unknown, re = /^[a-f0-9]{64}$/): string => {
  if (typeof v !== 'string' || !re.test(v)) throw new Error('Invalid evidence digest.')
  return v
}
const finite = (v: unknown, maximum: number): number => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > maximum) throw new Error('Invalid evidence count or duration.')
  return v
}
const integer = (v: unknown, maximum: number): number => {
  const n = finite(v, maximum)
  if (!Number.isSafeInteger(n)) throw new Error('Invalid evidence count.')
  return n
}
function timestamp(v: unknown): string | null {
  if (v == null) return null
  const s = text(v, 50)
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d\d:\d\d)$/.test(s) || !Number.isFinite(Date.parse(s))) throw new Error('Invalid run time.')
  return s
}
export type Side = { outcome: Outcome; exit_code: number; hold: string | null; elapsed_seconds: number; shadow_complete: boolean; shadow_segments: number; stdout_sha256: string; stderr_sha256: string }
type Location = { owner: string; operation: string; line: number; event: string; statement_sha256: string }
type Difference = { index: number; baseline: Location | null; candidate: Location | null }
export type RunRow = { id: number; witness_sha256: string; baseline?: Side; candidate?: Side; first_observed_line_difference?: Difference | null }
type Source = { commit: string; tree: string; archive_sha256: string }
export type Run = { schema: '1devteam.tgse.local-run.v1'; run: string; project: string | null; started_at: string | null; completed_at: string | null; state: 'running' | 'held' | 'completed'; authority: 'none'; image: string; engine: string; shadow_probe_sha256: string; operator_binding_sha256: string; sources?: { baseline: Source; candidate: Source }; results: RunRow[]; hold?: string; active?: { scenario: number; side: 'baseline' | 'candidate' } }
export type SavedRun = { report: Run; digest: string; importedAt: string }
export type SavedProject = { id: string; charter: Charter; updatedAt: string }
export type GraftSummary = { digest: string; project: string; revision: string; nodes: number; edges: number; importedAt: string; scope: 'instrument-integrity-only' }
export type Workspace = { schema: typeof WORKSPACE_KEY; projects: SavedProject[]; runs: SavedRun[]; grafts: GraftSummary[] }
export const emptyWorkspace = (): Workspace => ({schema:WORKSPACE_KEY, projects:[], runs:[], grafts:[]})

function parseSide(v: unknown): Side {
  const o=object(v)
  if (!['pass','fail','unrun'].includes(o.outcome as string) || typeof o.shadow_complete!=='boolean' ||
      typeof o.exit_code!=='number' || !Number.isSafeInteger(o.exit_code) || Math.abs(o.exit_code)>1000) throw new Error('Invalid run outcome.')
  const segments=integer(o.shadow_segments,200000)
  if (o.outcome!=='unrun' && (!o.shadow_complete || segments===0 || (o.outcome==='pass')!==(o.exit_code===0))) throw new Error('Outcome contradicts exit code or Shadow evidence.')
  return {outcome:o.outcome as Outcome,exit_code:o.exit_code,hold:o.hold==null?null:text(o.hold,1000),elapsed_seconds:finite(o.elapsed_seconds,86400),shadow_complete:o.shadow_complete,shadow_segments:segments,stdout_sha256:sha(o.stdout_sha256),stderr_sha256:sha(o.stderr_sha256)}
}
function parseLocation(v:unknown):Location|null {
  if(v==null) return null
  const o=object(v)
  return {owner:text(o.owner,400),operation:text(o.operation,400),line:integer(o.line,10_000_000),event:text(o.event,40),statement_sha256:sha(o.statement_sha256)}
}
function parseSource(v:unknown):Source {
  const o=object(v)
  return {commit:sha(o.commit,/^[a-f0-9]{40}$/),tree:sha(o.tree,/^[a-f0-9]{40}$/),archive_sha256:sha(o.archive_sha256)}
}
export function readRun(raw: string): Run {
  if (raw.length > MAX_WORKSPACE_BYTES) throw new Error('Run manifest is too large.')
  const v=object(JSON.parse(raw))
  if(v.schema!=='1devteam.tgse.local-run.v1'||v.authority!=='none'||!['running','held','completed'].includes(v.state as string)||
     typeof v.run!=='string'||!/^tgse-[a-f0-9]{32}$/.test(v.run)||!Array.isArray(v.results)||v.results.length>8) throw new Error('Not a supported TGSE local runner manifest.')
  const ids=new Set<number>()
  const rows=v.results.map(rawRow=>{
    const r=object(rawRow), id=integer(r.id,1000000)
    if(id<1||ids.has(id)) throw new Error('Repeated or invalid scenario ID.')
    ids.add(id)
    const row:RunRow={id,witness_sha256:sha(r.witness_sha256)}
    if(r.baseline!=null) row.baseline=parseSide(r.baseline)
    if(r.candidate!=null) row.candidate=parseSide(r.candidate)
    if(r.first_observed_line_difference===null) row.first_observed_line_difference=null
    else if(r.first_observed_line_difference!==undefined) {
      const d=object(r.first_observed_line_difference)
      row.first_observed_line_difference={index:integer(d.index,200000),baseline:parseLocation(d.baseline),candidate:parseLocation(d.candidate)}
    }
    return row
  })
  const sources=v.sources==null ? undefined : {baseline:parseSource(object(v.sources).baseline),candidate:parseSource(object(v.sources).candidate)}
  if(v.state==='completed'&&(!sources||rows.length===0||rows.some(r=>!r.baseline||!r.candidate||r.baseline.outcome==='unrun'||r.candidate.outcome==='unrun'))) throw new Error('Completed run lacks paired evidence.')
  let active: Run['active']
  if(v.state==='running'&&v.active!=null) {
    const value=object(v.active), scenario=integer(value.scenario,1000000)
    if(scenario<1||!ids.has(scenario)||(value.side!=='baseline'&&value.side!=='candidate')) throw new Error('Invalid active runner side.')
    active={scenario,side:value.side}
  }
  return {schema:'1devteam.tgse.local-run.v1',run:v.run,project:v.project==null?null:text(v.project),started_at:timestamp(v.started_at),completed_at:timestamp(v.completed_at),state:v.state as Run['state'],authority:'none',image:text(v.image,240),engine:text(v.engine,80),shadow_probe_sha256:sha(v.shadow_probe_sha256),operator_binding_sha256:sha(v.operator_binding_sha256),sources,results:rows,...(active?{active}:{}),...(v.hold==null?{}:{hold:text(v.hold,1000)})}
}
export function summarize(run:Run) {
  let pairs=0,improvements=0,regressions=0,candidateFailures=0,segments=0,observedSides=0,completeSides=0
  for(const row of run.results) {
    for(const side of [row.baseline,row.candidate]) if(side) {
      observedSides++; segments+=side.shadow_segments; if(side.shadow_complete) completeSides++
    }
    if(row.candidate?.outcome==='fail') candidateFailures++
    if(row.baseline&&row.candidate&&row.baseline.outcome!=='unrun'&&row.candidate.outcome!=='unrun') {
      pairs++
      if(row.baseline.outcome==='fail'&&row.candidate.outcome==='pass') improvements++
      if(row.baseline.outcome==='pass'&&row.candidate.outcome==='fail') regressions++
    }
  }
  return {pairs,improvements,regressions,candidateFailures,segments,observedSides,completeSides,missing:run.results.length-pairs}
}
export function bindRun(run:Run,charter:Charter) {
  if(run.project!==charter.project||run.sources?.baseline.commit!==charter.baseline||run.sources?.candidate.commit!==charter.candidate) throw new Error('Run and packet project or revision identities do not match.')
  if(run.state==='completed'&&run.results.length!==charter.scenarios.length) throw new Error('Run and packet scenario counts differ.')
  const observedIds=new Set(run.results.map(row=>row.id))
  if(charter.scenarios.some(s=>!observedIds.has(s.id)&&(s.baseline!=='unrun'||s.candidate!=='unrun'||s.baselineEvidence||s.candidateEvidence))) throw new Error('Packet claims evidence for an unobserved scenario.')
  for(const row of run.results) {
    const scenario=charter.scenarios.find(s=>s.id===row.id)
    if(!scenario) throw new Error('Run contains a scenario absent from the packet.')
    for(const role of ['baseline','candidate'] as const) {
      const side=row[role]
      if(!side) {
        if(scenario[role]!=='unrun'||scenario[role==='baseline'?'baselineEvidence':'candidateEvidence']) throw new Error('Packet claims evidence for an unobserved side.')
        continue
      }
      if(scenario[role]!==side.outcome) throw new Error('Run and packet recorded outcomes differ.')
      const ref=scenario[role==='baseline'?'baselineEvidence':'candidateEvidence']
      const prefix=`local:${run.run}/scenario-${row.id}/${role}/receipt.json#sha256=`
      if(!ref.startsWith(prefix)||! /^[a-f0-9]{64}$/.test(ref.slice(prefix.length))) throw new Error('Packet does not reference this run receipt.')
    }
  }
  return charter
}
export async function fileDigest(raw:string) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))
  return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
export function readGraft(raw:string,digest:string,importedAt:string):GraftSummary {
  const top=object(JSON.parse(raw))
  const data=top.result ? object(object(top.result).structuredContent) : top
  const pack=object(data.pack??data)
  const receipt=object(pack['graft-plus-receipt.json'])
  const graph=object(pack['dependency-graph.v1.json'])
  if(receipt.status!=='passed'||receipt.status_scope!=='instrument-integrity-only'||receipt.grants_execution_authority!==false||!Array.isArray(graph.nodes)||!Array.isArray(graph.edges)) throw new Error('Choose a GRAFT+ evidence pack with a passed instrument-integrity receipt and dependency graph.')
  // The browser reconstruction receipt identifies the actual pinned repository.
  // A source-slice MCP submission has an unpinned receipt; its revision is only declared.
  const pinned = typeof receipt.subject_sha==='string' && /^[a-f0-9]{40}$/.test(receipt.subject_sha)
  if(pinned && typeof data.declared_revision==='string' && data.declared_revision!==receipt.subject_sha) throw new Error('Declared revision conflicts with the GRAFT+ receipt.')
  return {digest:sha(digest),project:pinned&&typeof receipt.subject==='string'?text(receipt.subject):typeof data.project==='string'?text(data.project):'Imported GRAFT+ pack',revision:pinned?text(receipt.subject_sha):typeof data.declared_revision==='string'?text(data.declared_revision):'Revision not declared in import',nodes:integer(graph.nodes.length,200000),edges:integer(graph.edges.length,500000),importedAt,scope:'instrument-integrity-only'}
}
export function putGraft(w:Workspace,item:GraftSummary):Workspace {
  if(w.grafts.some(g=>g.digest===item.digest)) return w
  if(w.grafts.length>=MAX_GRAFTS) throw new Error("GRAFT storage limit reached. Export or remove a saved summary.")
  return {...w,grafts:[item,...w.grafts]}
}
export function putRun(w:Workspace,item:SavedRun):Workspace {
  const previous=w.runs.find(r=>r.report.run===item.report.run)
  if(previous&&previous.digest===item.digest) return w
  if(previous&&(previous.report.state==='completed'||previous.report.project!==item.report.project||previous.report.operator_binding_sha256!==item.report.operator_binding_sha256)) throw new Error('A different receipt has the same run ID; existing evidence was preserved.')
  if(!previous&&w.runs.length>=MAX_RUNS) throw new Error('Run storage limit reached. Export your workspace before removing a run.')
  return {...w,runs:[item,...w.runs.filter(r=>r.report.run!==item.report.run)]}
}
export function putProject(w:Workspace,p:SavedProject):Workspace {
  if(!p.charter.project.trim()) throw new Error('Name your project before saving.')
  if(!w.projects.some(x=>x.id===p.id)&&w.projects.length>=MAX_PROJECTS) throw new Error('Project storage limit reached. Export or remove a saved project.')
  return {...w,projects:[p,...w.projects.filter(x=>x.id!==p.id)]}
}
function unique(items:string[]) { if(new Set(items).size!==items.length) throw new Error('Duplicate workspace identity.') }
export function readWorkspace(raw:string):Workspace {
  if(raw.length>MAX_WORKSPACE_BYTES) throw new Error('Workspace exceeds the local storage limit.')
  const v=object(JSON.parse(raw))
  if(v.schema!==WORKSPACE_KEY||!Array.isArray(v.projects)||v.projects.length>MAX_PROJECTS||!Array.isArray(v.runs)||v.runs.length>MAX_RUNS||!Array.isArray(v.grafts)||v.grafts.length>MAX_GRAFTS) throw new Error('Invalid TGSE workspace.')
  const projects=v.projects.map(x=>{
    const p=object(x),id=text(p.id,80), updatedAt=timestamp(p.updatedAt)
    if(!updatedAt||! /^[a-zA-Z0-9-]+$/.test(id)) throw new Error('Invalid saved project.')
    return {id,updatedAt,charter:readPacket(JSON.stringify({schema:"1devteam.tgse.workbench.v1",charter:p.charter}))}
  })
  const runs=v.runs.map(x=>{const p=object(x),importedAt=timestamp(p.importedAt); if(!importedAt) throw new Error('Invalid import timestamp.');return {report:readRun(JSON.stringify(p.report)),digest:sha(p.digest),importedAt}})
  const grafts=v.grafts.map(x=>{const p=object(x),importedAt=timestamp(p.importedAt);if(!importedAt||p.scope!=='instrument-integrity-only') throw new Error('Invalid GRAFT summary.');return {digest:sha(p.digest),project:text(p.project),revision:text(p.revision),nodes:integer(p.nodes,200000),edges:integer(p.edges,500000),importedAt,scope:'instrument-integrity-only' as const}})
  unique(projects.map(p=>p.id));unique(runs.map(r=>r.report.run));unique(grafts.map(g=>g.digest))
  return {schema:WORKSPACE_KEY,projects,runs,grafts}
}
export function workspaceJson(w:Workspace) {
  const raw=JSON.stringify(w)
  if(raw.length>MAX_WORKSPACE_BYTES) throw new Error('Workspace storage limit reached. Export first, then remove older records.')
  return raw
}
