import { useEffect, useEffectEvent, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { readRun, summarize, type Run, type SavedProject } from '@/lib/tgse/dashboard'
import { readPacket, sameRunDefinition, type Charter } from '@/lib/tgse/workbench'

type Scope = { charter: Charter; image: string; runs: string[] }
type Evidence = { report_json?: string; packet: unknown }

async function localRequest<T>(token: string, path: string, body = {}, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/__tgse_local/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    redirect: 'error',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
  })
  const data = await response.json() as T & { error?: string }
  if (!response.ok) throw new Error(data.error ?? 'Local runner connection failed.')
  return data
}

export function LocalRunner({ projects, onEvidence, onSaveApproved }: {
  projects: SavedProject[]
  onEvidence: (raw: string, packet?: string) => Promise<void>
  onSaveApproved: (charter: Charter) => string
}) {
  const [available, setAvailable] = useState(false)
  const [code, setCode] = useState('')
  const [session, setSession] = useState<{token: string; scope: Scope} | null>(null)
  const [selected, setSelected] = useState('')
  const [runId, setRunId] = useState('')
  const [report, setReport] = useState<Run | null>(null)
  const [pending, setPending] = useState(false)
  const [note, setNote] = useState('')
  const saveEvidence = useEffectEvent(onEvidence)

  useEffect(() => {
    setAvailable(location.protocol === 'http:' && location.hostname === '127.0.0.1'
      && document.querySelector('meta[name="tgse-local-companion"]')?.getAttribute('content') === 'v1')
  }, [])

  useEffect(() => {
    if (!session || !runId) return
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    async function poll(token: string) {
      try {
        const data = await localRequest<Evidence>(token, 'evidence', {run: runId}, controller.signal)
        if (controller.signal.aborted) return
        if (data.report_json) {
          const raw = data.report_json
          const observed = readRun(raw)
          if (observed.run !== runId) throw new Error('The runner returned a different run.')
          setReport(observed)
          if (observed.state !== 'running') {
            await saveEvidence(raw, data.packet ? JSON.stringify(data.packet) : undefined)
            return
          }
        }
        timer = setTimeout(() => void poll(token), 1000)
      } catch (error) {
        if (!controller.signal.aborted) setNote(error instanceof Error ? error.message : 'Could not read local evidence.')
      }
    }
    void poll(session.token)
    return () => {controller.abort(); clearTimeout(timer)}
  }, [session, runId])

  async function pair() {
    setPending(true)
    setNote('')
    try {
      const token = code.trim()
      const info = await localRequest<{charter: unknown; image: string}>(token, 'inspect')
      const {runs} = await localRequest<{runs: string[]}>(token, 'recent')
      const charter = readPacket(JSON.stringify({schema: '1devteam.tgse.workbench.v1', charter: info.charter}))
      setSession({token, scope: {charter, image: info.image, runs}})
      setCode('')
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Pairing failed.')
    } finally {
      setPending(false)
    }
  }

  async function control(action: 'start' | 'cancel', id: string) {
    if (!session) return
    setPending(true)
    setNote('')
    try {
      await localRequest(session.token, action, {run: id})
      if (action === 'start') {
        setReport(null)
        setRunId(id)
        setSession({...session, scope: {...session.scope, runs: [id, ...session.scope.runs.filter(x => x !== id)].slice(0, 30)}})
      } else {
        setNote('Cancellation requested. Waiting for local cleanup.')
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Local request failed.')
      if (action === 'start') {
        // Keep the same ID after an uncertain response. Recovery never creates a second attempt.
        setRunId(id)
      }
    } finally {
      setPending(false)
    }
  }

  const project = projects.find(item => item.id === selected)
  const matched = session && project && sameRunDefinition(session.scope.charter, project.charter)
  const progress = report && summarize(report)
  return <section className="mt-4 space-y-3 rounded-[var(--radius-sm)] border border-[var(--border)] p-4">
    <h4 className="font-semibold">Local runner</h4>
    {!available ? <p className="text-sm text-[var(--text-muted)]">Runner connection unavailable here. Open the Lab from your local companion to execute a run.</p>
      : !session ? <form className="max-w-xl space-y-2" onSubmit={event => {event.preventDefault(); void pair()}}>
        <Label htmlFor="tgse-pair-code">Pairing code from your local terminal</Label>
        <Input id="tgse-pair-code" type="password" autoComplete="off" maxLength={64} value={code} onChange={event => setCode(event.target.value)}/>
        <Button type="submit" size="sm" disabled={pending || !code.trim()}>Pair local runner</Button>
      </form> : <>
        <p className="break-all text-sm">Approved project {session.scope.charter.project} · {session.scope.image}</p>
        <p className="break-all text-xs text-[var(--text-muted)]">{session.scope.charter.baseline} → {session.scope.charter.candidate}</p>
        <div className="max-w-xl space-y-2">
          <Label htmlFor="tgse-local-project">Saved project to run</Label>
          <select id="tgse-local-project" className="block w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2" value={selected} onChange={event => setSelected(event.target.value)}>
            <option value="">Choose a saved project</option>
            {projects.map(item => <option key={item.id} value={item.id}>{item.charter.project}</option>)}
          </select>
          {!projects.some(item => sameRunDefinition(item.charter, session.scope.charter)) &&
            <Button type="button" size="sm" variant="outline" onClick={() => {
              try {setSelected(onSaveApproved(session.scope.charter)); setNote('')}
              catch (error) {setNote(error instanceof Error ? error.message : 'Could not save project.')}
            }}>Save approved charter</Button>}
          {project && !matched && <p className="text-sm text-[var(--warning)]">This project’s charter differs from the approved local manifest.</p>}
          <Button type="button" size="sm" disabled={pending || !matched || (!!runId && (!report || report.state === 'running'))}
            onClick={() => void control('start', 'tgse-' + crypto.randomUUID().replaceAll('-', ''))}>Run approved pair</Button>
        </div>
        <div className="max-w-xl space-y-2">
          <Label htmlFor="tgse-local-run">Recent local attempts</Label>
          <select id="tgse-local-run" className="block w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2" value={runId}
            onChange={event => {setReport(null); setNote(''); setRunId(event.target.value)}}>
            <option value="">Choose a run to observe</option>
            {(runId && !session.scope.runs.includes(runId) ? [runId, ...session.scope.runs] : session.scope.runs)
              .map(id => <option key={id} value={id}>{id}</option>)}
          </select>
        </div>
        {runId && <div aria-live="polite" className="space-y-2 text-sm">
          <p>{report ? `${report.state} · ${progress?.observedSides} sides observed · ${progress?.segments} Shadow segments` : 'Waiting for the run record'}</p>
          {report?.active && <p>Scenario {report.active.scenario} · {report.active.side} running</p>}
          {report?.hold && <p className="text-[var(--warning)]">{report.hold}</p>}
          {report?.state === 'running' && <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void control('cancel', runId)}>Cancel run</Button>}
          {(!report || report.state === 'running') && <Button type="button" variant="outline" size="sm" disabled={pending || (!report && !matched)}
            onClick={() => void control('start', runId)}>Reconnect to attempt</Button>}
        </div>}
        <Button type="button" variant="ghost" size="sm" onClick={() => {setSession(null); setReport(null); setRunId(''); setNote('')}}>Disconnect</Button>
      </>}
    {note && <p role="status" className="break-words text-sm">{note}</p>}
  </section>
}
