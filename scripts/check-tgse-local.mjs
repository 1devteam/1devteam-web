import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { cp, mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'

const directory = await mkdtemp(join(tmpdir(), 'tgse-browser-'))
const repository = join(directory, 'source')
const output = join(directory, 'evidence')
const executable = process.env.TGSE_PYTHON || 'python3'
let companion, browser

function git(...args) {
  return execFileSync('git', ['-C', repository, ...args], {encoding: 'utf8'}).trim()
}

try {
  await mkdir(repository)
  await mkdir(output, {mode: 0o700})
  git('init', '-q')
  git('config', 'user.name', 'Independent witness')
  git('config', 'user.email', 'witness@example.invalid')
  const actor = join(repository, 'dispatch.py')
  await writeFile(actor, 'def dispatch(queue):\n    return queue[0]\n')
  git('add', 'dispatch.py')
  git('commit', '-qm', 'baseline: dispatch can index an empty queue')
  const baseline = git('rev-parse', 'HEAD')
  await writeFile(actor, 'def dispatch(queue):\n    if not queue:\n        return None\n    return queue[0]\n')
  git('commit', '-qam', 'candidate: guard empty queue')
  const candidate = git('rev-parse', 'HEAD')
  await writeFile(actor, 'raise RuntimeError("dirty checkout must never run")\n')
  const positive = join(directory, 'positive.py')
  const empty = join(directory, 'empty.py')
  await writeFile(positive, 'from dispatch import dispatch\nimport time\ntime.sleep(2)\nassert dispatch(["first", "second"]) == "first"\n')
  await writeFile(empty, 'from dispatch import dispatch\nassert dispatch([]) is None\n')

  const charter = {
    project: 'Local dispatch review', baseline, candidate,
    objective: 'Handle empty queues', constraints: 'Keep FIFO selection', structure: 'dispatch.py owns dispatch',
    residuals: '',
    scenarios: [
      {id: 1, name: 'FIFO', expected: 'Return first', kind: 'positive'},
      {id: 2, name: 'Empty', expected: 'Return None', kind: 'failure'},
    ].map(scenario => ({...scenario, baseline: 'unrun', candidate: 'unrun', baselineEvidence: '', candidateEvidence: ''})),
  }
  const packet = join(directory, 'packet.json')
  const manifest = join(directory, 'manifest.json')
  const image = process.env.TGSE_TEST_IMAGE
  await writeFile(packet, JSON.stringify({schema: '1devteam.tgse.workbench.v1', charter}))
  await writeFile(manifest, JSON.stringify({
    repository, output, packet, image: image || `python@sha256:${'a'.repeat(64)}`,
    witnesses: {'1': positive, '2': empty},
    docker_socket: image ? process.env.TGSE_TEST_SOCKET || '/var/run/docker.sock' : join(directory, 'missing.sock'),
    timeout_seconds: 20,
  }))
  companion = spawn(executable, ['tools/tgse-runner/companion.py', '--manifest', manifest, '--dist', resolve('dist'), '--port', '0'],
    {stdio: ['ignore', 'pipe', 'inherit']})
  const [address] = await Promise.race([
    once(companion.stdout, 'data'),
    once(companion, 'exit').then(([code]) => {throw new Error(`Companion exited with ${code}`)}),
  ])
  const [, origin, code] = String(address).match(/Open (http:\/\/127\.0\.0\.1:\d+)\/[^\n]+\nLocal pairing code: ([\w-]+)/)
  const invalid = await fetch(`${origin}/__tgse_local/inspect`, {
    method: 'POST', headers: {Origin: 'https://1devteam.com', Authorization: `Bearer ${code}`, 'Content-Type': 'application/json'}, body: '{}',
  })
  assert.equal(invalid.status, 403)
  assert.equal(invalid.headers.get('access-control-allow-origin'), null)

  browser = await chromium.launch({headless: true})
  const context = await browser.newContext({viewport: {width: 1440, height: 900}})
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto(`${origin}/tgse#tgse-runs`)
  const workspaceKey = '1devteam.tgse.dashboard.v1'
  await page.evaluate(({workspaceKey, charter}) => {
    localStorage.setItem(workspaceKey, JSON.stringify({
      schema: workspaceKey, projects: [{id: 'acceptance-project', charter, updatedAt: new Date().toISOString()}],
      runs: [], grafts: [],
    }))
  }, {workspaceKey, charter})
  await page.reload()

  async function pair() {
    await page.getByLabel('Pairing code from your local terminal').fill(code)
    await page.getByRole('button', {name: 'Pair local runner'}).click()
    await page.getByLabel('Saved project to run').waitFor()
  }

  await pair()
  await page.getByLabel('Saved project to run').selectOption('acceptance-project')
  await page.getByRole('button', {name: 'Run approved pair'}).click()
  if (image) {
    await page.getByText(/Scenario [12] · (baseline|candidate) running/).waitFor({timeout: 30_000})
  }
  await page.getByRole('button', {name: /Hide details tgse-/}).waitFor({timeout: 100_000})
  const evidence = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), workspaceKey)
  assert.equal(evidence.projects.length, 1)
  assert.equal(evidence.runs.length, 1)
  const report = evidence.runs[0].report
  assert.equal(report.state, image ? 'completed' : 'held')
  if (image) {
    assert.deepEqual(report.results.map(row => [row.baseline.outcome, row.candidate.outcome]), [['pass','pass'], ['fail','pass']])
    assert.ok(report.results[1].first_observed_line_difference)
    assert.equal(evidence.projects[0].charter.scenarios[1].candidate, 'pass')
    const digest = data => createHash('sha256').update(data).digest('hex')
    for (const row of report.results) {
      const witness = await readFile(row.id === 1 ? positive : empty)
      assert.equal(row.witness_sha256, digest(witness))
      for (const side of ['baseline', 'candidate']) {
        const relative = `scenario-${row.id}/${side}/receipt.json`
        const receipt = await readFile(join(output, report.run, relative))
        assert.deepEqual(JSON.parse(receipt), row[side])
        const scenario = evidence.projects[0].charter.scenarios.find(item => item.id === row.id)
        assert.equal(scenario[`${side}Evidence`], `local:${report.run}/${relative}#sha256=${digest(receipt)}`)
        const trace = JSON.parse(await readFile(join(output, report.run, `scenario-${row.id}`, side, 'shadow.json')))
        assert.equal(trace.segments.length, row[side].shadow_segments)
        assert.ok(trace.segments.length > 0)
        for (const stream of ['stdout', 'stderr']) {
          const log = await readFile(join(output, report.run, `scenario-${row.id}`, side, `${stream}.log`))
          assert.equal(digest(log), row[side][`${stream}_sha256`])
        }
      }
    }
  } else {
    assert.match(report.hold, /Docker socket/)
    assert.deepEqual(report.results, [])
    assert.deepEqual(evidence.projects[0].charter, charter)
  }
  assert.deepEqual((await readdir(output)).filter(name => name.startsWith('tgse-')), [report.run])
  assert.equal(JSON.parse(await readFile(join(output, report.run, 'run.json'), 'utf8')).run, report.run)
  assert.equal(await page.evaluate(code => Object.values(localStorage).some(value => value.includes(code)), code), false)
  const desktopAudit = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
  assert.deepEqual(desktopAudit.violations.map(finding => finding.id), [])
  await page.setViewportSize({width: 390, height: 844})
  await page.reload()
  await pair()
  await page.getByLabel('Recent local attempts').selectOption(report.run)
  await page.getByRole('button', {name: /Hide details tgse-/}).waitFor()
  const audit = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa']).analyze()
  assert.deepEqual(audit.violations.map(finding => finding.id), [])
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(pageErrors, [])
  if (process.env.TGSE_ACCEPTANCE_EVIDENCE) {
    const destination = resolve(process.env.TGSE_ACCEPTANCE_EVIDENCE)
    await mkdir(destination, {recursive: true})
    await cp(join(output, report.run), join(destination, report.run), {recursive: true})
  }
  console.log(`PASS real local dashboard pairing, ${report.state}, reload, reconnect, mobile axe and private run identity (${report.run})`)
} finally {
  await browser?.close()
  if (companion && companion.exitCode === null) {
    companion.kill('SIGINT')
    await once(companion, 'exit')
  }
  await rm(directory, {recursive: true, force: true})
}
