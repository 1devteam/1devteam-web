import { readFile } from 'node:fs/promises'
import AxeBuilder from '@axe-core/playwright'
import { chromium } from 'playwright'
import { preview } from 'vite'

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
          if (new URL(await page.getByRole('link', {name:'Request a TGSE engagement'}).getAttribute('href')).pathname !== 'hello@1devteam.com') throw new Error('managed intake destination changed')
        }

      } catch (error) {
        failures.push(`${viewport.name} ${route.path}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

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
