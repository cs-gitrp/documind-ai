// Copy pdf.js's worker next to the app so the source viewer (S2) loads it from our own origin.
// Runs before dev and build (pnpm skips pre/post hooks, so it's part of those scripts).
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const src = join(dirname(require.resolve('pdfjs-dist/package.json')), 'build', 'pdf.worker.min.mjs')
mkdirSync('public/pdfjs', { recursive: true })
copyFileSync(src, 'public/pdfjs/pdf.worker.min.mjs')
console.log('copied pdf.js worker to public/pdfjs/')
