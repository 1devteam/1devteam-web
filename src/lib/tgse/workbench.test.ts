import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assess, changeCharter, changeScenario, emptyCharter, makePacket, readPacket } from './workbench.ts'
test('empty charter cannot claim readiness', () => {
  assert.equal(assess(emptyCharter()).status, 'Review incomplete')
})
test('passing claims require paired evidence; failure controls must be defined', () => {
  const c = emptyCharter()
  Object.assign(c, {project:'Sample',baseline:'base',candidate:'next',objective:'goal',constraints:'no writes',structure:'map'})
  for (const s of c.scenarios) Object.assign(s,{name:'test',expected:'expected',baseline:'fail',candidate:'pass'})
  assert.equal(assess(c).comparable,0)
  for (const s of c.scenarios) Object.assign(s,{baselineEvidence:'base log',candidateEvidence:'next log'})
  assert.equal(assess(c).improvements,2)
  assert.equal(assess(c).status,'Ready for engineering review')
  c.scenarios[0].baseline='pass'
  c.scenarios[0].candidate='fail'
  assert.equal(assess(c).regressions,1)
  assert.equal(assess(c).status,'Review incomplete')
})
test('packet round trip ignores imported computed status; rejects malformed records', () => {
  const c = emptyCharter()
  const packet = makePacket(c)
  assert.deepEqual(readPacket(JSON.stringify({...packet,comparison:{status:'Verified'}})),c)
  assert.throws(()=>readPacket(JSON.stringify({...packet,charter:{...c,scenarios:[{id:1}]}})))
  assert.throws(()=>readPacket(JSON.stringify({...packet,charter:{...c,scenarios:[c.scenarios[0],c.scenarios[0]]}})))
  assert.throws(()=>readPacket('{}'))
})

test('changing a pinned candidate or scenario definition invalidates stale evidence', () => {
  const c = emptyCharter()
  const s = {...c.scenarios[0], baseline:'pass' as const, candidate:'pass' as const, baselineEvidence:'base', candidateEvidence:'candidate'}
  c.scenarios[0] = s
  const changed = changeCharter(c,'candidate','new revision')
  assert.equal(changed.scenarios[0].baselineEvidence,'base')
  assert.equal(changed.scenarios[0].candidate,'unrun')
  assert.equal(changed.scenarios[0].candidateEvidence,'')
  assert.equal(changeScenario(s,{expected:'new expectation'}).baseline,'unrun')
  assert.equal(changeScenario(s,{expected:'new expectation'}).candidateEvidence,'')
  assert.equal(s.candidateEvidence,'candidate')
})
