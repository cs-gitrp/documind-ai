// Copy runtime assets from node_modules next to the app, so they load from our own origin:
//   public/pdfjs/  pdf.js worker (S2 source viewer)
//   public/vad/    Silero voice-activity model, its audio worklet and the ONNX Runtime wasm (T2 hands-free)
// Runs before dev and build (pnpm skips pre/post hooks, so it's part of those scripts). Git-ignored.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const dist = (pkg) => dirname(require.resolve(pkg)) // each package's entry lives in its dist/ folder

const files = [
  [join(dirname(require.resolve('pdfjs-dist/package.json')), 'build', 'pdf.worker.min.mjs'), 'public/pdfjs'],
  [join(dist('@ricky0123/vad-web'), 'silero_vad_v5.onnx'), 'public/vad'],
  [join(dist('@ricky0123/vad-web'), 'vad.worklet.bundle.min.js'), 'public/vad'],
  [join(dist('onnxruntime-web'), 'ort-wasm-simd-threaded.wasm'), 'public/vad'],
  [join(dist('onnxruntime-web'), 'ort-wasm-simd-threaded.mjs'), 'public/vad'],
]
for (const [src, dir] of files) {
  mkdirSync(dir, { recursive: true })
  copyFileSync(src, join(dir, basename(src)))
}
console.log(`copied ${files.length} runtime assets to public/`)
