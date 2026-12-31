import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = path.resolve('dist')
const assetsDir = path.join(dist, 'assets')
const html = await readFile(path.join(dist, 'index.html'), 'utf8')
const files = (await readdir(assetsDir)).filter((file) => file.endsWith('.js'))
const entryMatch = html.match(/<script[^>]+src="\/assets\/([^"]+\.js)"/)
if (!entryMatch) throw new Error('Unable to locate the client entry bundle in dist/index.html')

const sizes = []
for (const file of files) {
  const content = await readFile(path.join(assetsDir, file))
  sizes.push({ file, raw: content.length, gzip: gzipSync(content).length })
}

sizes.sort((a, b) => b.gzip - a.gzip)
const entry = sizes.find((item) => item.file === entryMatch[1])
if (!entry) throw new Error(`Entry bundle ${entryMatch[1]} was not found in dist/assets`)

const totalGzip = sizes.reduce((sum, item) => sum + item.gzip, 0)
// TGSE is an independently lazy-loaded operational dashboard. Reserve its own
// budget; keep all other route assets at the pre-dashboard measured ceiling.
const tgsePage = sizes.filter(item => /^TgsePage-.*\.js$/.test(item.file))
const tgseRoute = sizes.filter(item => /^(TgsePage|dashboard|workbench)-.*\.js$/.test(item.file))
const labRoute = sizes.filter(item => /^LabPage-.*\.js$/.test(item.file))
// Lab's route-local interactive 3D projection has a dedicated 8 KiB ceiling; no WebGL/3D dependency.
const labGzip = labRoute.reduce((sum,item) => sum+item.gzip,0)
const tgseGzip = tgseRoute.reduce((sum,item) => sum+item.gzip,0)
const otherGzip = totalGzip - tgseGzip - labGzip
const largest = sizes[0]
const limits = {
  entryGzip: 90 * 1024,
  largestChunkGzip: 120 * 1024,
  totalGzip: 244 * 1024,
  labRouteGzip: 8 * 1024,
  otherGzip: 216 * 1024,
  tgseRouteGzip: 18 * 1024,
}

const failures = []
if (tgsePage.length !== 1) failures.push("Expected one independently lazy TGSE route chunk")
if (labRoute.length !== 1 || labGzip > limits.labRouteGzip) failures.push(`Expected one lazy Lab route within ${limits.labRouteGzip} gzip bytes`)
if (otherGzip > limits.otherGzip) failures.push(`non-TGSE gzip ${otherGzip} exceeds ${limits.otherGzip}`)
if (tgseGzip > limits.tgseRouteGzip) failures.push(`TGSE route gzip ${tgseGzip} exceeds ${limits.tgseRouteGzip}`)
if (entry.gzip > limits.entryGzip) failures.push(`entry gzip ${entry.gzip} exceeds ${limits.entryGzip}`)
if (largest.gzip > limits.largestChunkGzip) failures.push(`largest chunk ${largest.file} gzip ${largest.gzip} exceeds ${limits.largestChunkGzip}`)
if (totalGzip > limits.totalGzip) failures.push(`total JS gzip ${totalGzip} exceeds ${limits.totalGzip}`)

console.log(`Entry JS: ${(entry.gzip / 1024).toFixed(1)} KiB gzip (${entry.file})`)
console.log(`Largest JS chunk: ${(largest.gzip / 1024).toFixed(1)} KiB gzip (${largest.file})`)
console.log(`TGSE route/shared evidence JS: ${(tgseGzip / 1024).toFixed(1)} KiB gzip; Lab: ${(labGzip / 1024).toFixed(1)} KiB gzip; all other JS: ${(otherGzip / 1024).toFixed(1)} KiB gzip`)
console.log(`Total JS: ${(totalGzip / 1024).toFixed(1)} KiB gzip across ${sizes.length} chunks`)

if (failures.length) {
  console.error('Bundle budget failed:')
  failures.forEach((failure) => console.error(`- ${failure}`))
  process.exit(1)
}

console.log('PASS bundle budgets')
