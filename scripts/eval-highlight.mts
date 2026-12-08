/**
 * S2 check: can the viewer find every passage on its PDF page? (PRD target: >= 95%.)
 *
 * Uses pdf.js (the same text layer the browser builds) and lib/pdf-match.ts (the same matcher the viewer
 * uses) on every passage of the benchmark corpus PDFs, indexed by the backend's own ingestion.
 *
 *   node --experimental-strip-types scripts/eval-highlight.mts [path/to/documind-backend]
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { matchPassage, type MatchQuality } from '../lib/pdf-match.ts'

const backend = process.argv[2] ?? '../documind-backend'
const corpus = join(backend, 'evals/benchmark/corpus')
const index = join(backend, 'evals/benchmark/.index')

const totals: Record<MatchQuality, number> = { exact: 0, anchors: 0, partial: 0, none: 0 }
const perDoc: Record<string, Record<MatchQuality, number>> = {}
const misses: { doc: string; chunk: number; page: number; start: string }[] = []

for (const file of readdirSync(corpus).filter((f) => f.endsWith('.pdf'))) {
  const id = file.replace(/\.pdf$/, '')
  const meta = JSON.parse(readFileSync(join(index, `${id}_meta.json`), 'utf8')) as { chunks: string[]; pages: number[] }
  const pdf = await getDocument({ data: new Uint8Array(readFileSync(join(corpus, file))), verbosity: 0 }).promise
  const pageItems = new Map<number, string[]>()
  const counts: Record<MatchQuality, number> = { exact: 0, anchors: 0, partial: 0, none: 0 }
  for (let i = 0; i < meta.chunks.length; i++) {
    const page = meta.pages[i]
    if (!pageItems.has(page)) {
      const content = await (await pdf.getPage(page)).getTextContent()
      pageItems.set(page, content.items.map((it) => ('str' in it ? it.str : '')))
    }
    const m = matchPassage(pageItems.get(page)!, meta.chunks[i])
    counts[m.quality]++
    totals[m.quality]++
    if (m.quality === 'none' || m.quality === 'partial') misses.push({ doc: file, chunk: i, page, start: meta.chunks[i].slice(0, 70) })
  }
  perDoc[file] = counts
  console.log(file, counts)
}

const n = Object.values(totals).reduce((a, b) => a + b, 0)
const located = totals.exact + totals.anchors
const summary = { passages: n, ...totals, located_rate: +(located / n).toFixed(4), with_partial_rate: +((located + totals.partial) / n).toFixed(4), target: 0.95 }
console.log(summary)
if (misses.length) console.log('not fully located:', misses.slice(0, 10))
writeFileSync('scripts/eval-highlight.results.json', JSON.stringify({ summary, perDoc, misses }, null, 2))
