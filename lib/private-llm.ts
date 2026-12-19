/**
 * Private mode: the answer is written by a model running in this browser (WebLLM on WebGPU), so no outside AI
 * service sees the question or the answer. DocuMind's server still searches the documents and returns the same
 * hardened prompt a normal chat would send (POST /api/private/context); nothing is saved there.
 *
 * The result is a Response whose body has exactly the chat endpoint's stream format, so the chat screen handles it
 * like any other answer: tokens, then `\n__SESSION_ID__<empty>__SOURCES__[…]`. Extra markers:
 *   ⟦private {state, progress, model}⟧   loading / answering / done (the last one wins)
 *   ⟦guard {blocked_urls}⟧               links the passages don't contain, removed (the server's output guard
 *                                         can't see this answer, so the same rule runs here)
 */

import type { MLCEngine } from '@mlc-ai/web-llm'
import { apiFetch } from './api'
import { API_BASE } from './client-id'

export const PRIVATE_MODELS = [
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 1.5B', size: '~1 GB', note: 'Balanced. Many languages.' },
  { id: 'Qwen2.5-3B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 3B', size: '~2 GB', note: 'Better answers, needs a stronger GPU.' },
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', label: 'Qwen 2.5 0.5B', size: '~0.4 GB', note: 'Smallest and fastest; simplest answers.' },
] as const

const MODE_KEY = 'documind_private_mode'
const MODEL_KEY = 'documind_private_model'
const EVENT = 'documind:private-mode'

export function isPrivateMode(): boolean {
  return typeof window !== 'undefined' && localStorage.getItem(MODE_KEY) === '1'
}

export function setPrivateMode(on: boolean) {
  localStorage.setItem(MODE_KEY, on ? '1' : '0')
  window.dispatchEvent(new Event(EVENT))
}

export function privateModel(): string {
  const saved = typeof window !== 'undefined' ? localStorage.getItem(MODEL_KEY) : null
  return PRIVATE_MODELS.some((m) => m.id === saved) ? saved! : PRIVATE_MODELS[0].id
}

export function setPrivateModel(id: string) {
  localStorage.setItem(MODEL_KEY, id)
  window.dispatchEvent(new Event(EVENT))
}

export function onPrivateModeChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn)
  window.addEventListener('storage', fn)
  return () => {
    window.removeEventListener(EVENT, fn)
    window.removeEventListener('storage', fn)
  }
}

export function modelLabel(id: string): string {
  return PRIVATE_MODELS.find((m) => m.id === id)?.label ?? id
}

type Adapter = { features: { has(f: string): boolean } }

/** Whether this browser can run the model: WebGPU with a usable adapter, and whether it has 16-bit float shaders. */
export async function webgpuStatus(): Promise<{ ok: boolean; f16?: boolean; reason?: string }> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<Adapter | null> } }).gpu
  if (!gpu) return { ok: false, reason: 'This browser has no WebGPU. Chrome, Edge or Brave on a desktop with a GPU can run it.' }
  try {
    const adapter = await gpu.requestAdapter()
    return adapter
      ? { ok: true, f16: adapter.features.has('shader-f16') }
      : { ok: false, reason: 'WebGPU is there but this GPU isn’t supported by the browser (often an older GPU or driver).' }
  } catch {
    return { ok: false, reason: 'WebGPU is blocked in this browser.' }
  }
}

/** The build to load: older GPUs without 16-bit float shaders get the same model's 32-bit (q4f32) build. */
export async function resolvedModel(): Promise<string> {
  const id = privateModel()
  const gpu = await webgpuStatus()
  return gpu.ok && gpu.f16 === false ? id.replace('q4f16_1', 'q4f32_1') : id
}

// ── The engine (one per page, kept while the tab is open) ──────────────────────────────────────────────────────

let engine: Promise<MLCEngine> | null = null
let engineModel: string | null = null
const listeners = new Set<(p: { progress: number; text: string }) => void>()

export async function loadEngine(onProgress?: (p: { progress: number; text: string }) => void): Promise<MLCEngine> {
  const model = await resolvedModel()
  if (onProgress) listeners.add(onProgress)
  if (engine && engineModel === model) return engine.finally(() => onProgress && listeners.delete(onProgress))
  const previous = engine
  engineModel = model
  engine = (async () => {
    if (previous) await previous.then((e) => e.unload()).catch(() => {})
    const webllm = await import('@mlc-ai/web-llm')
    return webllm.CreateMLCEngine(model, {
      initProgressCallback: (r) => listeners.forEach((fn) => fn({ progress: r.progress, text: r.text })),
    })
  })()
  engine.catch(() => {
    engine = null
    engineModel = null
  })
  return engine.finally(() => onProgress && listeners.delete(onProgress))
}

/** Is the chosen model already downloaded (in the browser's cache)? */
export async function isModelCached(): Promise<boolean> {
  try {
    const webllm = await import('@mlc-ai/web-llm')
    return await webllm.hasModelInCache(await resolvedModel())
  } catch {
    return false
  }
}

export async function deleteCachedModel(): Promise<void> {
  const webllm = await import('@mlc-ai/web-llm')
  if (engine) {
    await engine.then((e) => e.unload()).catch(() => {})
    engine = null
    engineModel = null
  }
  for (const m of PRIVATE_MODELS) {
    for (const id of [m.id, m.id.replace('q4f16_1', 'q4f32_1')]) await webllm.deleteModelAllInfoInCache(id).catch(() => {})
  }
}

// ── The answer, as a chat stream ───────────────────────────────────────────────────────────────────────────────

const URL_RE = /https?:\/\/[^\s)<>\]"']+/g

/** URLs in the answer that no passage contains (the server's guard_output rule). */
export function unknownUrls(answer: string, passages: string[]): string[] {
  const known = passages.join('\n')
  return [...new Set(answer.match(URL_RE) ?? [])].filter((u) => !known.includes(u.replace(/[.,;:]+$/, '')))
}

/** One generation at a time: the engine isn't safe to share between two answers (a re-sent question aborts the
 * first, and React's development mode sends twice), so each waits for the one before it. */
let queue: Promise<unknown> = Promise.resolve()

class Aborted extends Error {}

export function privateAnswer(opts: { query: string; documentId: string; documentIds?: string[]; collectionId?: string; signal?: AbortSignal }): Response {
  const enc = new TextEncoder()
  const model = privateModel()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true
      const put = (s: string) => {
        if (open) controller.enqueue(enc.encode(s))
      }
      const close = () => {
        if (open) {
          open = false
          controller.close()
        }
      }
      const check = () => {
        if (opts.signal?.aborted) throw new Aborted()
      }
      const mark = (state: string, extra: Record<string, unknown> = {}) =>
        put(`\n⟦private ${JSON.stringify({ state, model: modelLabel(model), ...extra })}⟧\n`)
      const finish = (sources: unknown[]) => {
        put(`\n__SESSION_ID____SOURCES__${JSON.stringify(sources)}`)
        close()
      }
      try {
        const res = await apiFetch(`${API_BASE}/api/private/context`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: opts.query,
            ...(opts.documentId ? { document_id: opts.documentId } : opts.collectionId ? { collection_id: opts.collectionId } : opts.documentIds?.length ? { document_ids: opts.documentIds } : {}),
          }),
          signal: opts.signal,
        })
        check()
        if (!res.ok) {
          let detail = 'DocuMind could not search your documents right now.'
          try {
            detail = (await res.json())?.detail || detail
          } catch {
            /* not JSON */
          }
          mark('error')
          put(detail)
          return finish([])
        }
        const ctx = (await res.json()) as { messages: { role: string; content: string }[] | null; sources: { text: string }[] }
        check()
        if (!ctx.messages) {
          // no model ran: no "answered on this device" badge
          put("I couldn't find that in your documents.")
          return finish([])
        }
        const gpu = await webgpuStatus()
        if (!gpu.ok) {
          mark('error')
          put(`Private mode can't run here: ${gpu.reason} Turn it off in Settings to answer with DocuMind's models.`)
          return finish(ctx.sources)
        }
        let last = -1
        mark('loading', { progress: 0 })
        const e = await loadEngine(({ progress }) => {
          const pct = Math.floor(progress * 100)
          if (pct !== last) {
            last = pct
            mark('loading', { progress })
          }
        })
        check()
        // wait for any answer still being written, then write this one
        const turn = queue.then(async () => {
          check()
          mark('answering')
          const stop = () => void e.interruptGenerate()
          opts.signal?.addEventListener('abort', stop)
          try {
            const chunks = await e.chat.completions.create({
              messages: ctx.messages as { role: 'system' | 'user' | 'assistant'; content: string }[],
              stream: true,
              temperature: 0.2,
              max_tokens: 900,
            })
            let answer = ''
            for await (const c of chunks) {
              const t = c.choices[0]?.delta?.content ?? ''
              if (t) {
                answer += t
                put(t)
              }
            }
            return answer
          } finally {
            opts.signal?.removeEventListener('abort', stop)
          }
        })
        queue = turn.catch(() => {})
        const answer = await turn
        check()
        const blocked = unknownUrls(answer, ctx.messages.map((m) => m.content))   // the full passages, as sent
        if (blocked.length) put(`\n⟦guard ${JSON.stringify({ blocked_urls: blocked, leaked: false })}⟧\n`)
        mark('done')
        finish(ctx.sources)
      } catch (err) {
        if (err instanceof Aborted || opts.signal?.aborted) return close()
        mark('error')
        put(`The on-device model stopped: ${err instanceof Error ? err.message : 'unknown error'}.`)
        finish([])
      }
    },
  })
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
