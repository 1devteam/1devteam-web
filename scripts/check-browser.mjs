import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'
import { preview } from 'vite'
import { handleTgseMcp } from '../src/lib/tgse/mcp.ts'

const manifest = JSON.parse(await readFile('shared/route-manifest.json', 'utf8'))
const library = JSON.parse(await readFile('shared/library-documents.json', 'utf8'))
const documentPaths = library.map((entry) => `/documents/${entry.slug}/${entry.edition}.md`)
const knownPaths = new Set([...manifest.map((route) => route.path), ...documentPaths])
const origin = 'http://127.0.0.1:4173'
const canonicalOrigin = 'https://1devteam.com'

async function closePreviewServer(server) {
  await new Promise((resolve, reject) => {
    server.httpServer.close((error) => {
      if (error) reject(error)
      else resolve()
    })
  })
}

const failures = []
let browser
let previewServer

try {
  previewServer = await preview({
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true,
    },
  })

  browser = await chromium.launch({ headless: true })
  const downloads = await browser.newContext()
  try {
    for (const documentPath of documentPaths) {
      const response = await downloads.request.get(`${origin}${documentPath}`)
      const expected = await readFile(`public${documentPath}`, 'utf8')
      if (!response.ok() || await response.text() !== expected) failures.push(`Library download missing or differs: ${documentPath}`)
    }
  } finally {
    await downloads.close()
  }

  for (const viewport of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport })
    const page = await context.newPage()
    // Vite preview does not execute Pages Functions. Route only this endpoint to
    // the actual service implementation (not a mock discovery response).
    await page.route('**/tgse/mcp', async route => {
      const response=await handleTgseMcp(new Request('https://1devteam.com/tgse/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream'},body:route.request().postData()}))
      await route.fulfill({status:response.status,contentType:'application/json',body:await response.text()})
    })
    let runtimeErrors = []

    page.on('pageerror', (error) => runtimeErrors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') runtimeErrors.push(message.text())
    })

    for (const route of manifest) {
      runtimeErrors = []
      try {
        const response = await page.goto(`${origin}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 10_000 })
        if (!response?.ok()) failures.push(`${viewport.name} ${route.path}: HTTP ${response?.status() ?? 'no response'}`)
        await page.locator('main#main h1').first().waitFor({ state: 'visible', timeout: 4_000 })

        const result = await page.evaluate(({ expectedTitle, known }) => {
          const labelsControl = (control) => {
            if (control.getAttribute('aria-label') || control.getAttribute('aria-labelledby')) return true
            if (control.id && document.querySelector(`label[for="${CSS.escape(control.id)}"]`)) return true
            return Boolean(control.closest('label'))
          }

          const anchors = [...document.querySelectorAll('a[href]')]
          const internalLinks = anchors
            .map((anchor) => anchor.getAttribute('href'))
            .filter(Boolean)
            .filter((href) => href.startsWith('/'))
            .map((href) => new URL(href, location.origin).pathname)

          const brokenFragments = anchors
            .map((anchor) => anchor.getAttribute('href'))
            .filter((href) => href?.startsWith('#') && href.length > 1)
            .filter((href) => !document.getElementById(decodeURIComponent(href.slice(1))))

          const duplicateIds = [...document.querySelectorAll('[id]')]
            .map((element) => element.id)
            .filter((id, index, ids) => id && ids.indexOf(id) !== index)

          const canonical = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null
          const robots = document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null

          return {
            titleMatches: document.title === expectedTitle,
            mainCount: document.querySelectorAll('main#main').length,
            h1Count: document.querySelectorAll('main h1').length,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            imagesMissingAlt: [...document.querySelectorAll('img')].filter((image) => !image.hasAttribute('alt')).length,
            unlabeledControls: [...document.querySelectorAll('input, select, textarea')].filter((control) => !labelsControl(control)).length,
            unknownLinks: [...new Set(internalLinks.filter((pathname) => !known.includes(pathname)))],
            brokenFragments: [...new Set(brokenFragments)],
            duplicateIds: [...new Set(duplicateIds)],
            canonical,
            robots,
          }
        }, { expectedTitle: route.title, known: [...knownPaths] })

        if (!result.titleMatches) failures.push(`${viewport.name} ${route.path}: document title does not match route manifest`)
        if (result.mainCount !== 1) failures.push(`${viewport.name} ${route.path}: expected one main#main, found ${result.mainCount}`)
        if (result.h1Count !== 1) failures.push(`${viewport.name} ${route.path}: expected one H1 in main content, found ${result.h1Count}`)
        if (result.overflow > 1) failures.push(`${viewport.name} ${route.path}: horizontal overflow of ${result.overflow}px`)
        if (result.imagesMissingAlt) failures.push(`${viewport.name} ${route.path}: ${result.imagesMissingAlt} image(s) missing alt attributes`)
        if (result.unlabeledControls) failures.push(`${viewport.name} ${route.path}: ${result.unlabeledControls} form control(s) lack labels`)
        if (result.unknownLinks.length) failures.push(`${viewport.name} ${route.path}: unknown internal route link(s): ${result.unknownLinks.join(', ')}`)
        if (result.brokenFragments.length) failures.push(`${viewport.name} ${route.path}: broken same-page fragment(s): ${result.brokenFragments.join(', ')}`)
        if (result.duplicateIds.length) failures.push(`${viewport.name} ${route.path}: duplicate id(s): ${result.duplicateIds.join(', ')}`)
        const canonicalPath = route.canonical ?? (route.path === '/' ? '/' : route.path)
        const expectedCanonical = `${canonicalOrigin}${canonicalPath === '/' ? '/' : canonicalPath}`
        if (route.robots.startsWith('index') && result.canonical !== expectedCanonical) {
          failures.push(`${viewport.name} ${route.path}: canonical is ${result.canonical ?? 'missing'}, expected ${expectedCanonical}`)
        }
        if (result.robots !== route.robots) failures.push(`${viewport.name} ${route.path}: robots metadata is ${result.robots ?? 'missing'}`)
        if (runtimeErrors.length) failures.push(`${viewport.name} ${route.path}: runtime console/page errors: ${runtimeErrors.join(' | ')}`)

        const accessibility = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze()
        if (accessibility.violations.length) {
          const summary = accessibility.violations
            .map((violation) => `${violation.id} (${violation.nodes.length})`)
            .join(', ')
          failures.push(`${viewport.name} ${route.path}: axe violations: ${summary}`)
        }
        if (route.path === '/tgse') {
          await page.getByText('4 hosted tools discovered', {exact:true}).waitFor()
          if (!await page.getByRole('heading',{name:'TGSE Dashboard'}).isVisible()) throw new Error('TGSE dashboard not visible')
          const labNav=page.getByRole('navigation',{name:'Lab workspace'})
          const show=async (label,id)=>{await labNav.getByRole('link',{name:label,exact:true}).click();await page.locator('#'+id).waitFor({state:'visible'});if(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)>1)throw new Error('Lab view causes horizontal overflow: '+label)}
          const auditView=async label=>{const a=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();if(a.violations.length)throw new Error(label+' accessibility: '+a.violations.map(v=>v.id+' ('+v.nodes.length+')').join(', '))}
          await show('Qualification workbench','workbench')
          if(await page.locator('#dashboard').isVisible()) throw new Error('Dashboard still visible in workbench view')
          if(await page.locator('#tgse-project').evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(11, 20, 40)') throw new Error('Workbench input does not use Lab theme')
          await auditView('Workbench')
          if (!await page.getByText('Review incomplete', { exact: true }).isVisible()) throw new Error('empty charter unexpectedly ready')
          for (const [id, value] of Object.entries({ project: 'Browser control', baseline: 'base123', candidate: 'cand456', objective: 'restore behavior', constraints: 'no writes', structure: 'source map reference' })) {
            await page.locator(`#tgse-${id}`).fill(value)
          }
          for (const [index, scenario] of (await page.locator('fieldset').all()).entries()) {
            await scenario.getByLabel('Scenario name').fill('Control ' + index)
            await scenario.getByLabel('Expected behavior').fill('Observed evidence matches expectation')
            await scenario.getByLabel('Baseline observed result').selectOption('fail')
            await scenario.getByLabel('Candidate observed result').selectOption('pass')
            await scenario.getByLabel('Baseline evidence reference').fill('baseline log')
            await scenario.getByLabel('Candidate evidence reference').fill('candidate log')
          }
          if (!await page.getByText('Ready for engineering review', { exact: true }).isVisible()) throw new Error('complete comparison did not update')
          const downloading = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Download project packet' }).click()
          const download = await downloading
          const packet = JSON.parse(await readFile(await download.path(), 'utf8'))
          if (packet.comparison.improvements !== 2 || packet.evidenceStatus !== 'operator-reported; not independently verified') throw new Error('incorrect downloaded comparison')
          await page.locator('#tgse-candidate').fill('different revision')
          if (!await page.getByText('Review incomplete', { exact: true }).isVisible()) throw new Error('stale comparison retained')
          await page.locator('#tgse-import').setInputFiles({name:'packet.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))})
          await page.getByText('Ready for engineering review', { exact: true }).waitFor()
          await show('Projects','tgse-projects')
          if(await page.locator('#workbench').isVisible()) throw new Error('Workbench still visible in Projects view')
          await auditView('Projects')
          await page.getByRole('button',{name:'Save current project'}).click()
          await page.getByText('Project saved in this browser.',{exact:true}).waitFor()
          const runRaw=await readFile('src/lib/tgse/reference-run.json')
          const packetRaw=await readFile('src/lib/tgse/reference-packet.json')
          await show('Simulation runs','tgse-runs')
          await page.locator('#tgse-run-import').setInputFiles([
            {name:'run.json',mimeType:'application/json',buffer:runRaw},
            {name:'packet.json',mimeType:'application/json',buffer:packetRaw}
          ])
          await page.getByText('Run and matching project packet saved locally.',{exact:true}).waitFor()
          await page.locator('#tgse-runs').getByText('Pallets ItsDangerous historical comparison',{exact:true}).waitFor()
          if (!await page.locator('#tgse-runs').getByText('First observed statement difference',{exact:true}).first().isVisible()) throw new Error('Shadow divergence missing from actual run import')
          const graftResponse=await handleTgseMcp(new Request('https://1devteam.com/tgse/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'graft_reconstruct_sources',arguments:{project:'Browser structural control',declared_revision:'test revision',files:[{path:'a.py',content:'def calculate():\n    return 42\n'}]}}})}))
          await auditView('Simulation runs')
          await show('Structural evidence','tgse-graft')
          await page.locator('#tgse-graft-import').setInputFiles({name:'graft.json',mimeType:'application/json',buffer:Buffer.from(await graftResponse.text())})
          await page.getByText('GRAFT evidence summary saved locally.',{exact:true}).waitFor()
          await auditView('Structural evidence')
          await page.reload({waitUntil:'domcontentloaded'})
          await page.locator('#tgse-graft').getByRole('button',{name:'Remove Browser structural control'}).waitFor()
          await show('Simulation runs','tgse-runs')
          await page.locator('#tgse-runs').getByText('Pallets ItsDangerous historical comparison',{exact:true}).waitFor()
          await show('Projects','tgse-projects')
          await page.getByRole('button',{name:'Open Browser control'}).click()
          await page.getByText('Ready for engineering review',{exact:true}).waitFor()
          // Explicitly test responsive layout after loading real evidence.
          if(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)>1) throw new Error('Dashboard evidence causes horizontal overflow')
          await show('Managed services','managed')
          await auditView('Managed services')
          await show('Engineering method','tgse-method')
          await auditView('Engineering method')
          await show('Managed services','managed')
          if (new URL(await page.getByRole('link', {name:'Request a TGSE engagement'}).getAttribute('href')).pathname !== 'hello@1devteam.com') throw new Error('managed intake destination changed')
        }

      } catch (error) {
        failures.push(`${viewport.name} ${route.path}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    // Controlled pinned source-provider fixture; actual browser indexing, canonical
    // GRAFT+ archive worker and cross-tool handoff are exercised, not mocked.
    try {
      const repo = 'lab-control/sample'
      const pinned = 'a'.repeat(40), tree = 'b'.repeat(40)
      const source='def lab_handoff_unique():\n    return 127\n'
      await page.route('https://api.github.com/repos/lab-control/sample**',async route=>{
        const url=new URL(route.request().url())
        let body
        if(url.pathname.endsWith('/commits/'+pinned)) body={sha:pinned,commit:{tree:{sha:tree}}}
        else if(url.pathname.endsWith('/git/trees/'+tree)) body={sha:tree,truncated:false,tree:[{path:'app.py',type:'blob',sha:'c'.repeat(40),size:source.length}]}
        else if(url.pathname.endsWith('/commits')) body=[]
        else if(url.pathname.endsWith('/'+repo)) body={name:'sample',full_name:repo,description:'Controlled lab fixture',default_branch:'main',private:false,html_url:'https://github.com/'+repo}
        else throw new Error('unexpected controlled repository request '+url.pathname)
        await route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(body)})
      })
      await page.route('https://raw.githubusercontent.com/lab-control/sample/**',route=>route.fulfill({status:200,contentType:'text/plain',headers:{'access-control-allow-origin':'*'},body:source}))
      await page.goto(origin+'/lab',{waitUntil:'domcontentloaded'})
      await page.getByRole('heading',{name:'The Lab.'}).waitFor()
      await page.getByText('Illustrative 3D model',{exact:true}).waitFor()
      const graph=page.getByTestId('reciprocal-graph')
      const graphNode=graph.locator('[data-mechanism="execution"]')
      const initialProjection=await graphNode.getAttribute('transform')
      await page.getByRole('button',{name:'Rotate graph right'}).click()
      if(await graphNode.getAttribute('transform')===initialProjection)throw new Error('3D rotation did not change projection')
      await page.getByRole('button',{name:'Reset graph view'}).click()
      if(await graphNode.getAttribute('transform')!==initialProjection)throw new Error('3D reset did not restore projection')
      if(viewport.name==='desktop') {
        const box=await graph.boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+45,box.y+box.height/2+20,{steps:5});await page.mouse.up();if(await graphNode.getAttribute('transform')===initialProjection)throw new Error('Graph drag did not change projection')
      }
      await page.getByRole('button',{name:'Evidence',exact:true}).click()
      await page.getByText('Verified observations, relationships and provenance.',{exact:false}).waitFor()
      await page.getByText('Requests for evidence, new observations and withdrawals.',{exact:false}).waitFor()
      if(viewport.name==='mobile') await page.getByRole('button',{name:'Open menu'}).click()
      await page.getByRole('navigation',{name:viewport.name==='mobile'?'Mobile':'Primary'}).getByRole('link',{name:'R&D',exact:true}).click()
      await page.waitForURL('**/research')
      await page.getByRole('heading',{name:'Machine-native systems. Source-backed progress.'}).waitFor()
      await page.goto(origin+'/lab',{waitUntil:'domcontentloaded'})
      await page.getByRole('heading',{name:'The Lab.'}).waitFor()
      await page.getByRole('link',{name:'Open GRAFT+'}).click()
      await page.getByLabel('Paste owner/repo').fill('https://github.com/'+repo+'/tree/'+pinned)
      await page.getByRole('button',{name:'Reconstruct',exact:true}).click()
      await page.getByRole('button',{name:'Use in TGSE',exact:true}).waitFor({timeout:15000})
      if(await page.locator('.lab-theme').evaluate(e=>getComputedStyle(e).backgroundColor)!=='rgb(8, 14, 32)') throw new Error('GRAFT workbench lost Lab theme')
      const graftAudit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();if(graftAudit.violations.length)throw new Error('GRAFT workspace accessibility: '+graftAudit.violations.map(v=>v.id+' ('+v.nodes.length+')').join(', '))
      await page.getByRole('button',{name:'Use in TGSE',exact:true}).click()
      await page.waitForURL('**/tgse#tgse-graft',{timeout:15000})
      const structural=page.locator('#tgse-graft')
      await structural.getByRole('button',{name:'Remove https://github.com/'+repo}).waitFor()
      await structural.getByText(pinned,{exact:true}).waitFor()
      await page.reload({waitUntil:'domcontentloaded'})
      await structural.getByRole('button',{name:'Remove https://github.com/'+repo}).waitFor()
      await page.getByRole('navigation',{name:'Lab workspace'}).getByRole('link',{name:'Projects',exact:true}).click()
      await page.locator('#tgse-projects').getByRole('button',{name:'Open Browser control'}).waitFor()
      const retained=await page.evaluate(()=>localStorage.getItem('1devteam.tgse.dashboard.v1'))
      const saved=JSON.parse(retained)
      if(!saved.grafts.some(g=>g.revision===pinned&&g.nodes>0&&g.scope==='instrument-integrity-only')||retained.includes('return 127')) throw new Error('handoff failed to retain canonical pinned summary only')
      if(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)>1) throw new Error('handoff caused horizontal overflow')
    } catch(error) { failures.push(`${viewport.name} Lab handoff: ${error instanceof Error?error.message:String(error)}`) }

    await page.close()
    await context.close()
  }
} finally {
  if (browser) await browser.close()
  if (previewServer) await closePreviewServer(previewServer)
}

if (failures.length) {
  console.error('Browser regression audit failed:')
  failures.forEach((failure) => console.error(`- ${failure}`))
  process.exit(1)
}

console.log(`PASS browser + WCAG regression audit across ${manifest.length} routes at desktop and mobile viewports`)
