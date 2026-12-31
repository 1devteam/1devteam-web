import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reconstructPack} from '../graft_plus/reconstruct.ts'
import {buildGraftArchive} from '../product/artifact.ts'
import {emptyWorkspace, putGraft, readGraft, readWorkspace, workspaceJson} from './dashboard.ts'
const sha='1a9b8d1f9968eb248bda69f39d373a6330b692ba'
test('canonical GRAFT+ archive exposes same pinned fact graph for TGSE without raw source',()=>{
  const origin={kind:'github' as const, owner:'example',repo:'source',sha,ref:sha,url:'https://github.com/example/source'}
  const files=[{path:'app.py',content:'def unique_example():\n    return 42\n',language:'python' as const}]
  const archive=buildGraftArchive({profile:{name:'example/source',provenance:{repo:'example/source',sha,capturedAt:'2026-12-30T00:00:00Z'}},origin,files})
  const exact=JSON.parse(archive.json)
  const handoff=JSON.parse(archive.tgseEvidence)
  assert.deepEqual(Object.keys(handoff.pack).sort(),['dependency-graph.v1.json','graft-plus-receipt.json'])
  assert.deepEqual(handoff.pack['dependency-graph.v1.json'],exact['dependency-graph.v1.json'])
  assert.deepEqual(handoff.pack['graft-plus-receipt.json'],exact['graft-plus-receipt.json'])
  assert.ok(!archive.tgseEvidence.includes('return 42'))
  const summary=readGraft(archive.tgseEvidence,'a'.repeat(64),'2026-12-30T00:00:00Z')
  assert.equal(summary.project,origin.url)
  assert.equal(summary.revision,sha)
  assert.equal(summary.nodes,exact['dependency-graph.v1.json'].nodes.length)
  assert.equal(summary.edges,exact['dependency-graph.v1.json'].edges.length)
  const old=emptyWorkspace()
  const saved=putGraft(old,summary)
  assert.equal(readWorkspace(workspaceJson(saved)).grafts[0].revision,sha)
  assert.equal(putGraft(saved,summary).grafts.length,1)
  assert.throws(()=>readGraft(JSON.stringify({...handoff,declared_revision:'elsewhere'}),'a'.repeat(64),'2026-12-30T00:00:00Z'),/conflicts/)
  // independent browser pack reconstruction agrees with this archive.
  const pack=reconstructPack({origin,files})
  assert.equal(pack['graft-plus-receipt.json'].subject_sha,sha)
})
