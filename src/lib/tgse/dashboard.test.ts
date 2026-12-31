import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readRun, summarize, bindRun, emptyWorkspace, putRun, putProject, workspaceJson, readWorkspace, readGraft} from './dashboard.ts'
import {readPacket} from './workbench.ts'
const raw=readFileSync(new URL('./reference-run.json',import.meta.url),'utf8')
const packet=readFileSync(new URL('./reference-packet.json',import.meta.url),'utf8')
const run=readRun(raw)
const charter=readPacket(packet)
const digest='a'.repeat(64)
const stamp='2026-12-31T00:43:53Z'
test('true qualified reference preserves paired outcomes and actual Shadow segments',()=>{
  assert.deepEqual(summarize(run),{pairs:2,improvements:1,regressions:0,candidateFailures:0,segments:272,observedSides:4,completeSides:4,missing:0})
  assert.equal(bindRun(run,charter),charter)
  assert.equal(run.results[1].first_observed_line_difference?.candidate?.operation,'TimestampSigner.unsign')
})
test('cannot infer completed execution from incomplete or contradictory Shadow manifest',()=>{
  const parsed=JSON.parse(raw);delete parsed.results[0].candidate
  assert.throws(()=>readRun(JSON.stringify(parsed)),/lacks paired/)
  parsed.state='running';assert.equal(summarize(readRun(JSON.stringify(parsed))).missing,1)
  const fake=JSON.parse(raw);fake.results[0].baseline.shadow_complete=false
  assert.throws(()=>readRun(JSON.stringify(fake)),/contradicts/)
  const ids=JSON.parse(raw);ids.results[1].id=ids.results[0].id
  assert.throws(()=>readRun(JSON.stringify(ids)),/Repeated/)
})
test('a packet cannot be attached to the wrong revisions or different scenario outcome',()=>{
  assert.throws(()=>bindRun(run,{...charter,candidate:'wrong'}),/identities/)
  const changed=JSON.parse(packet);changed.charter.scenarios[1].baseline='pass'
  assert.throws(()=>bindRun(run,readPacket(JSON.stringify(changed))),/outcomes differ/)
  const missing=JSON.parse(packet);missing.charter.scenarios[1].baselineEvidence='unrelated log'
  assert.throws(()=>bindRun(run,readPacket(JSON.stringify(missing))),/does not reference/)
})
test('browser workspace round-trips projects and run metadata without duplicate receipts',()=>{
  const w=putProject(putRun(emptyWorkspace(),{report:run,digest,importedAt:stamp}),{id:'project-1',charter,updatedAt:stamp})
  assert.deepEqual(readWorkspace(workspaceJson(w)),w)
  assert.equal(putRun(w,{report:run,digest,importedAt:stamp}).runs.length,1)
  assert.throws(()=>putRun(w,{report:run,digest:'b'.repeat(64),importedAt:stamp}),/same run ID/)
  const bad=JSON.parse(workspaceJson(w));bad.projects.push(bad.projects[0])
  assert.throws(()=>readWorkspace(JSON.stringify(bad)),/Duplicate/)
})
test('GRAFT import retains summary only and rejects claims of authority',()=>{
  const data={project:'Example',declared_revision:'abc',pack:{'graft-plus-receipt.json':{status:'passed',status_scope:'instrument-integrity-only',grants_execution_authority:false},'dependency-graph.v1.json':{nodes:[{},{}],edges:[{}]},other:'secret raw text not stored'}}
  assert.deepEqual(readGraft(JSON.stringify(data),digest,stamp),{digest,project:'Example',revision:'abc',nodes:2,edges:1,importedAt:stamp,scope:'instrument-integrity-only'})
  data.pack['graft-plus-receipt.json'].grants_execution_authority=true
  assert.throws(()=>readGraft(JSON.stringify(data),digest,stamp),/instrument-integrity/)
})
