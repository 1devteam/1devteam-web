import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { handleTgseMcp } from './mcp.ts'

test('official MCP client discovers actual tools; packet interoperation and static reconstruction', async () => {
  const transport = new StreamableHTTPClientTransport(new URL('https://1devteam.com/tgse/mcp'), {
    fetch: (input, init) => handleTgseMcp(new Request(input, init)),
  })
  const client = new Client({ name: 'tgse-test', version: '1.0.0' })
  await client.connect(transport)
  try {
    const tools = await client.listTools()
    assert.deepEqual(tools.tools.map(t => t.name).sort(), ['graft_reconstruct_sources','tgse_compare_packet','tgse_method','tgse_prepare_packet'])
    const method = await client.callTool({name:'tgse_method',arguments:{}})
    assert.ok(method.structuredContent)
    assert.equal((method.structuredContent.capability as Record<string,unknown>).runtimeSimulation, 'not available at this endpoint')
    const prepared = await client.callTool({name:'tgse_prepare_packet',arguments:{project:'test',baseline:'a',candidate:'b',objective:'fix behavior',constraints:'no writes',structure:'source proof',scenarios:[{name:'positive',expected:'success',kind:'positive'},{name:'failure',expected:'safe failure',kind:'failure'}]}})
    assert.ok(prepared.structuredContent)
    assert.equal((prepared.structuredContent.comparison as Record<string,unknown>).status,'Review incomplete')
    const packet = prepared.structuredContent as { charter: { scenarios: Array<Record<string,unknown>> }; comparison: Record<string,unknown> }
    packet.comparison = {status:'Pretend verified'}
    for (const row of packet.charter.scenarios) Object.assign(row,{baseline:'fail',candidate:'pass',baselineEvidence:'log A',candidateEvidence:'log B'})
    const compare = await client.callTool({name:'tgse_compare_packet',arguments:{packet_json:JSON.stringify(packet)}})
    assert.ok(compare.structuredContent)
    assert.equal((compare.structuredContent.comparison as Record<string,unknown>).improvements,2)
    assert.equal(compare.structuredContent?.evidenceStatus,'operator-reported; not independently verified')
    const graft = await client.callTool({name:'graft_reconstruct_sources',arguments:{project:'slice',declared_revision:'declared-only',files:[{path:'app.py',content:'from helper import calculate\ndef run():\n    return calculate()\n'},{path:'helper.py',content:'def calculate():\n    return 42\n'}]}})
    assert.equal(graft.isError,undefined)
    assert.match(String(graft.structuredContent?.provenance),/revision unverified/)
    const pack = graft.structuredContent?.pack as Record<string,unknown>
    assert.ok(pack['dependency-graph.v1.json'])
    assert.equal((pack['graft-plus-receipt.json'] as Record<string,unknown>).status_scope,'instrument-integrity-only')
    assert.equal((pack['graft-plus-receipt.json'] as Record<string,unknown>).grants_execution_authority,false)
    const rejected = await client.callTool({name:'graft_reconstruct_sources',arguments:{project:'slice',declared_revision:'a',files:[{path:'../private.py',content:'x'}]}})
    assert.equal(rejected.isError,true)
  } finally { await client.close() }
})
test('rejects foreign origins, untrusted host, batches and oversized body at HTTP boundary', async () => {
  const send = (body:string, headers:HeadersInit = {}, url='https://1devteam.com/tgse/mcp') => handleTgseMcp(new Request(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json,text/event-stream',...headers},body}))
  assert.equal((await send('{}',{origin:'https://evil.example'})).status,403)
  assert.equal((await send('{}',{},'https://evil.example/tgse/mcp')).status,403)
  assert.equal((await send('[]')).status,400)
  assert.equal((await send('x'.repeat(120001))).status,413)
  assert.equal((await handleTgseMcp(new Request('https://1devteam.com/tgse/mcp'))).status,405)
})
