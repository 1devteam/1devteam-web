import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import { emptyCharter, makePacket, newScenario, readPacket } from './workbench.ts'
import { reconstructPack } from '../graft_plus/reconstruct.ts'

const text = z.string().max(2000)
const scenarioDef = z.object({ name: text.min(1), expected: text.min(1), kind: z.enum(['positive', 'failure']) }).strict()
const source = z.object({ path: z.string().min(1).max(180).regex(/^[\w./@+-]+$/), content: z.string().max(8000) }).strict()
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const
const maxBody = 120_000
const maxOutput = 200_000
const maxSourceBytes = 24_000
const encoder = new TextEncoder()

function result(data: Record<string, unknown>) {
  const content = JSON.stringify(data)
  if (encoder.encode(content).length > maxOutput) return failure('Result exceeds service limit. Use a smaller source slice or full GRAFT+ workbench.')
  return { content: [{ type: 'text' as const, text: content }], structuredContent: data }
}
function failure(message: string) { return { isError: true as const, content: [{ type: 'text' as const, text: message }] } }
async function sha256(value: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))
  return Array.from(bytes, v => v.toString(16).padStart(2, '0')).join('')
}

export function createTgseMcp() {
  const server = new McpServer({ name: '1DevTeam TGSE', version: '0.1.0' }, { instructions: 'The AI owns engineering judgment. TGSE exposes bounded deterministic mechanisms. GRAFT+ provides facts, not plan or deployment authority. This public stateless endpoint accepts only nonconfidential material. Retain packet responses in the client. No remote repository execution, Shadow capture, project storage, credentials or payments.' })
  server.registerTool('tgse_method', {
    description: 'Use to retrieve TGSE operating sequence, responsibilities and service boundaries before planning a software change.',
    annotations,
  }, () => result({
    name: 'Trace-Grounded Structural Engineering', method: 'https://1devteam.com/library/tgse/v1', continuousMethod: 'https://1devteam.com/library/tgse-plus/v1',
    process: ['Reconstruct actual source and contracts; establish a pinned baseline.', 'Define objective, invariants and independent positive and failure-path scenarios.', 'Construct reversible candidate and exercise baseline/candidate in isolated comparable environments.', 'Trace first divergence, correct owning mechanism, and repeat until evidence supports the scope.', 'Verify actual runtime, preserve residuals and rollback, then separately decide promotion.'],
    capability: { charter: 'available', scopedSourceReconstruction: 'available', pairedEvidenceComparison: 'available', runtimeSimulation: 'not available at this endpoint', shadowCapture: 'not available at this endpoint', persistentProjectState: 'client-owned packet', localPythonRunner: 'Optional separately installed operator-owned MCP runner: https://github.com/1devteam/1devteam-web/tree/main/tools/tgse-runner; this hosted endpoint cannot invoke it' }, toolAuthority: 'none',
  }))
  server.registerTool('tgse_prepare_packet', {
    description: 'Use to establish a TGSE charter and independently specified scenarios. Returns the same versioned packet used by the website; no tests are marked run.',
    inputSchema: { project: text.min(1), baseline: text.min(1), candidate: text.optional(), objective: text.min(1), constraints: text.min(1), structure: text.optional(), residuals: text.optional(), scenarios: z.array(scenarioDef).min(1).max(20) }, annotations,
  }, args => result(makePacket({ ...emptyCharter(), ...args, candidate: args.candidate ?? '', structure: args.structure ?? '', residuals: args.residuals ?? '', scenarios: args.scenarios.map((s, i) => ({ ...newScenario(i + 1, s.kind), name: s.name, expected: s.expected })) })))
  server.registerTool('tgse_compare_packet', {
    description: 'Use to recompute baseline/candidate evidence comparison from a TGSE workbench packet with recorded observations. Does not trust an imported verdict or independently verify the evidence. Never claims execution.',
    inputSchema: { packet_json: z.string().max(90_000) }, annotations,
  }, ({ packet_json }) => {
    try { return result(makePacket(readPacket(packet_json))) }
    catch { return failure('Invalid TGSE workbench packet. Use tgse_prepare_packet or export a valid website packet.') }
  })
  server.registerTool('graft_reconstruct_sources', {
    description: 'Use for a small, public/sanitized supplied source slice. Runs the existing GRAFT+ browser-port reconstruction engine on literal supplied files (not a fetched or complete repository), with source digests and all returned instrument artifacts. Do not include secrets, tokens or private source. Does not execute code or recommend changes.',
    inputSchema: { project: text.min(1), declared_revision: text, files: z.array(source).min(1).max(12) }, annotations,
  }, async ({ project, declared_revision, files }) => {
    const seen = new Set<string>()
    let size = 0
    for (const f of files) {
      if (f.path.split('/').some(p => ['', '.', '..'].includes(p)) || seen.has(f.path) || /(^|\/)(\.env[^/]*|\.git|node_modules)(\/|$)/i.test(f.path)) return failure('Invalid, repeated or disallowed source path.')
      seen.add(f.path)
      size += encoder.encode(f.content).length
      if (size > maxSourceBytes) return failure('Source exceeds 24 KB aggregate limit. Use the full GRAFT+ workbench.')
      if (/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-proj-|AKIA)[A-Za-z0-9_-]{12,}/.test(f.content)) return failure('Potential credential detected. Submit only sanitized public material.')
    }
    try {
      const input = await Promise.all(files.map(async f => ({ path: f.path, sha256: await sha256(f.content) })))
      // Provenance deliberately does not claim the client-declared revision was independently fetched.
      const pack = reconstructPack({ files, origin: { repo: 'client-supplied-slice' } })
      return result({ project, declared_revision, provenance: 'client-supplied slice; revision unverified; not whole-repository coverage', input, pack })
    } catch { return failure('Source reconstruction failed. No result was qualified.') }
  })
  return server
}

function errorResponse(status: number, message: string) {
  return new Response(JSON.stringify({ jsonrpc: '2.0', error: { code: -32600, message }, id: null }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
}

export async function handleTgseMcp(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const trustedHost = ['1devteam.com','www.1devteam.com','1devteam-dgr.pages.dev'].includes(url.hostname) || /^[a-z0-9-]+\.1devteam-dgr\.pages\.dev$/.test(url.hostname)
  if (!trustedHost || (request.headers.has('host') && request.headers.get('host') !== url.host)) return errorResponse(403, 'Untrusted host.')
  const origin = request.headers.get('origin')
  if (origin && ![url.origin, 'https://chatgpt.com'].includes(origin)) return errorResponse(403, 'Untrusted origin.')
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { 'Allow': 'POST', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return errorResponse(415, 'Expected application/json.')
  if (Number(request.headers.get('content-length') ?? 0) > maxBody) return errorResponse(413, 'Request too large.')
  const reader = request.body?.getReader()
  if (!reader) return errorResponse(400, 'Missing request.')
  const decoder = new TextDecoder()
  let size = 0, body = ''
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.length
      if (size > maxBody) { await reader.cancel(); return errorResponse(413, 'Request too large.') }
      body += decoder.decode(part.value, { stream: true })
    }
    body += decoder.decode()
  } catch { return errorResponse(400, 'Unreadable request.') }
  let parsed: unknown
  try { parsed = JSON.parse(body) }
  catch { return errorResponse(400, 'Invalid JSON.') }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return errorResponse(400, 'Expected one JSON-RPC message.')
  const server = createTgseMcp()
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  try {
    await server.connect(transport)
    const response = await transport.handleRequest(request, { parsedBody: parsed })
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'no-store')
    headers.set('X-Robots-Tag', 'noindex')
    return new Response(response.body, { status: response.status, headers })
  } finally {
    // JSON response has already been produced; no stream/session is retained.
    await server.close()
  }
}
