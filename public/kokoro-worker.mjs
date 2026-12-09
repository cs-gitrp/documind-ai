// Kokoro text-to-speech in a Web Worker (T1 "Natural voice", English). Loaded only when the user turns it on.
// kokoro-js comes from the jsDelivr CDN at runtime (not bundled: transformers.js and Next.js bundling don't mix
// well), and the 82M-parameter model from the Hugging Face CDN; both are cached by the browser after the first use.
//
// Messages in:  { type: 'load' } | { type: 'speak', id, text, voice }
// Messages out: { type: 'progress', loaded, total } | { type: 'ready', device } | { type: 'audio', id, samples, rate }
//               | { type: 'error', id?, message }

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'
let tts = null

async function load() {
  const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm')
  const webgpu = !!(self.navigator && self.navigator.gpu && (await self.navigator.gpu.requestAdapter().catch(() => null)))
  const device = webgpu ? 'webgpu' : 'wasm'
  const files = new Map()
  tts = await KokoroTTS.from_pretrained(MODEL, {
    dtype: webgpu ? 'fp32' : 'q8', // the kokoro-js docs recommend fp32 on WebGPU, q8 on WebAssembly
    device,
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file) {
        files.set(p.file, { loaded: p.loaded || 0, total: p.total || 0 })
        let loaded = 0
        let total = 0
        for (const f of files.values()) {
          loaded += f.loaded
          total += f.total
        }
        self.postMessage({ type: 'progress', loaded, total })
      }
    },
  })
  self.postMessage({ type: 'ready', device })
}

self.onmessage = async (e) => {
  const msg = e.data
  try {
    if (msg.type === 'load') {
      if (!tts) await load()
      else self.postMessage({ type: 'ready' })
    } else if (msg.type === 'speak') {
      if (!tts) await load()
      const audio = await tts.generate(msg.text, { voice: msg.voice || 'af_heart' })
      const samples = audio.audio
      self.postMessage({ type: 'audio', id: msg.id, samples, rate: audio.sampling_rate }, [samples.buffer])
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: msg.id, message: String((err && err.message) || err) })
  }
}
