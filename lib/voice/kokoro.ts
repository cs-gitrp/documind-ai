/**
 * T1 "Natural voice": Kokoro (open weights, Apache-2.0) running in a Web Worker (public/kokoro-worker.mjs).
 * English only (kokoro-js ships English voices); Hindi answers keep the system voice. Opt-in from Settings,
 * because the model is a ~90 MB download the first time (then cached by the browser).
 */

export type VoiceEngine = 'system' | 'natural'
const KEY = 'documind_voice_engine'

export function getVoiceEngine(): VoiceEngine {
  if (typeof window === 'undefined') return 'system'
  return localStorage.getItem(KEY) === 'natural' ? 'natural' : 'system'
}

export function setVoiceEngine(e: VoiceEngine) {
  localStorage.setItem(KEY, e)
}

type Pending = { resolve: (a: { samples: Float32Array; rate: number }) => void; reject: (e: Error) => void }

class KokoroVoice {
  private worker: Worker | null = null
  private ready: Promise<string> | null = null
  private pending = new Map<number, Pending>()
  private seq = 0
  onProgress?: (loaded: number, total: number) => void
  device: string | null = null

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    const w = new Worker('/kokoro-worker.mjs', { type: 'module' })
    w.onmessage = (e: MessageEvent) => {
      const m = e.data
      if (m.type === 'progress') this.onProgress?.(m.loaded, m.total)
      else if (m.type === 'audio') {
        this.pending.get(m.id)?.resolve({ samples: m.samples, rate: m.rate })
        this.pending.delete(m.id)
      } else if (m.type === 'error' && m.id !== undefined) {
        this.pending.get(m.id)?.reject(new Error(m.message))
        this.pending.delete(m.id)
      }
    }
    this.worker = w
    return w
  }

  /** Download (first time) and load the model; resolves with the device used ('webgpu' | 'wasm'). */
  load(): Promise<string> {
    if (this.ready) return this.ready
    const w = this.ensureWorker()
    this.ready = new Promise<string>((resolve, reject) => {
      const onMsg = (e: MessageEvent) => {
        if (e.data.type === 'ready') {
          w.removeEventListener('message', onMsg)
          this.device = e.data.device ?? this.device
          resolve(this.device ?? 'wasm')
        } else if (e.data.type === 'error' && e.data.id === undefined) {
          w.removeEventListener('message', onMsg)
          this.ready = null
          reject(new Error(e.data.message))
        }
      }
      w.addEventListener('message', onMsg)
      w.postMessage({ type: 'load' })
    })
    return this.ready
  }

  get loaded() {
    return this.device !== null
  }

  synth(text: string, voice = 'af_heart'): Promise<{ samples: Float32Array; rate: number }> {
    const id = ++this.seq
    const w = this.ensureWorker()
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      w.postMessage({ type: 'speak', id, text, voice })
    })
  }
}

/** One shared instance: the model loads once per tab. */
export const kokoro = typeof window !== 'undefined' ? new KokoroVoice() : (null as unknown as KokoroVoice)
