export const outcomes = ['unrun', 'pass', 'fail'] as const
export type Outcome = typeof outcomes[number]
export type Scenario = { id: number; name: string; expected: string; kind: 'positive' | 'failure'; baseline: Outcome; baselineEvidence: string; candidate: Outcome; candidateEvidence: string }
export type Charter = { project: string; baseline: string; candidate: string; objective: string; constraints: string; structure: string; residuals: string; scenarios: Scenario[] }
export const newScenario = (id: number, kind: Scenario['kind'] = 'positive'): Scenario => ({ id, name: '', expected: '', kind, baseline: 'unrun', baselineEvidence: '', candidate: 'unrun', candidateEvidence: '' })
export const emptyCharter = (): Charter => ({ project: '', baseline: '', candidate: '', objective: '', constraints: '', structure: '', residuals: '', scenarios: [newScenario(1), newScenario(2, 'failure')] })
const present = (value: string) => value.trim().length > 0
export function changeCharter(c: Charter, key: Exclude<keyof Charter, 'scenarios'>, value: string): Charter {
  if (c[key] === value) return c
  const resetBaseline = ['project','baseline','objective','constraints','structure'].includes(key)
  const resetCandidate = ['project','candidate','objective','constraints','structure'].includes(key)
  return { ...c, [key]: value, scenarios: c.scenarios.map(s => ({
    ...s,
    ...(resetBaseline ? { baseline: 'unrun' as const, baselineEvidence: '' } : {}),
    ...(resetCandidate ? { candidate: 'unrun' as const, candidateEvidence: '' } : {}),
  })) }
}
export function changeScenario(s: Scenario, update: Partial<Scenario>): Scenario {
  const changedDefinition = (['name','expected','kind'] as const).some(k => k in update && update[k] !== s[k])
  return changedDefinition ? { ...s, ...update, baseline: 'unrun', baselineEvidence: '', candidate: 'unrun', candidateEvidence: '' } : { ...s, ...update }
}
export function assess(charter: Charter) {
  const defined = charter.scenarios.filter(s => present(s.name) && present(s.expected))
  const comparable = defined.filter(s => s.baseline !== 'unrun' && s.candidate !== 'unrun' && present(s.baselineEvidence) && present(s.candidateEvidence))
  const regressions = comparable.filter(s => s.baseline === 'pass' && s.candidate === 'fail').length
  const improvements = comparable.filter(s => s.baseline === 'fail' && s.candidate === 'pass').length
  const failures = comparable.filter(s => s.candidate === 'fail').length
  const missing = charter.scenarios.length - comparable.length
  const blockers: string[] = []
  if (![charter.project, charter.baseline, charter.candidate, charter.objective, charter.constraints, charter.structure].every(present)) blockers.push('Complete the charter, revisions, constraints and structural evidence.')
  if (charter.baseline.trim() === charter.candidate.trim()) blockers.push('Identify distinguishable baseline and candidate states.')
  if (!defined.some(s => s.kind === 'positive') || !defined.some(s => s.kind === 'failure')) blockers.push('Define both a positive control and a failure-path scenario.')
  if (missing) blockers.push(`${missing} scenario(s) lack a complete paired result and evidence references.`)
  if (failures) blockers.push(`${failures} candidate scenario(s) failed.`)
  return { total: charter.scenarios.length, comparable: comparable.length, improvements, regressions, failures, missing, blockers, status: blockers.length ? 'Review incomplete' : 'Ready for engineering review' }
}
export function makePacket(charter: Charter) {
  return { schema: '1devteam.tgse.workbench.v1', evidenceStatus: 'operator-reported; not independently verified', charter, comparison: assess(charter) }
}
export function readPacket(raw: string): Charter {
  const obj: unknown = JSON.parse(raw)
  if (!obj || typeof obj !== 'object' || !('schema' in obj) || obj.schema !== '1devteam.tgse.workbench.v1' || !('charter' in obj)) throw new Error('Not a TGSE workbench packet.')
  const c = obj.charter as Record<string, unknown>
  if (!c || typeof c !== 'object') throw new Error('Missing charter.')
  const fields = ['project','baseline','candidate','objective','constraints','structure','residuals'] as const
  const checkText = (v: unknown): v is string => typeof v === 'string' && v.length <= 2000
  if (!fields.every(key => checkText(c[key])) || !Array.isArray(c.scenarios) || c.scenarios.length < 1 || c.scenarios.length > 40) throw new Error('Invalid charter or scenario count.')
  const ids = new Set<number>()
  const scenarios = c.scenarios.map((s: unknown) => {
    if (!s || typeof s !== 'object') throw new Error('Invalid scenario.')
    const row = s as Record<string, unknown>
    if (typeof row.id !== 'number' || !Number.isSafeInteger(row.id) || row.id < 1 || row.id > 1000000 || ids.has(row.id) ||
        (row.kind !== 'positive' && row.kind !== 'failure') || !outcomes.includes(row.baseline as Outcome) || !outcomes.includes(row.candidate as Outcome) ||
        ![row.name,row.expected,row.baselineEvidence,row.candidateEvidence].every(checkText)) throw new Error('Invalid scenario fields.')
    ids.add(row.id)
    return {id: row.id, name: row.name, expected: row.expected, kind: row.kind, baseline: row.baseline, baselineEvidence: row.baselineEvidence, candidate: row.candidate, candidateEvidence: row.candidateEvidence} as Scenario
  })
  return { ...Object.fromEntries(fields.map(k => [k,c[k]])), scenarios } as Charter
}

export function sameRunDefinition(left: Charter, right: Charter) {
  const keys = ['project', 'baseline', 'candidate', 'objective', 'constraints', 'structure'] as const
  return keys.every(key => left[key] === right[key])
    && left.scenarios.length === right.scenarios.length
    && left.scenarios.every(a => right.scenarios.some(b =>
      a.id === b.id && a.name === b.name && a.kind === b.kind && a.expected === b.expected))
}
