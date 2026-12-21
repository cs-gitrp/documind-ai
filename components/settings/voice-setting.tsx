'use client'

import { useEffect, useState } from 'react'
import { Check, Loader2, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getVoiceEngine, kokoro, setVoiceEngine, type VoiceEngine } from '@/lib/voice/kokoro'
import { Speaker } from '@/lib/voice/speech'

const OPTIONS: { id: VoiceEngine; label: string; note: string }[] = [
  { id: 'system', label: 'System voice', note: 'Instant, no download. Uses your browser’s voices, including Hindi where available.' },
  { id: 'natural', label: 'Natural voice', note: 'Kokoro, an open neural voice running in your browser. English; a one-time ~90 MB download.' },
]

/** T1: which voice reads answers aloud. The natural voice downloads once and then runs offline in the browser. */
export function VoiceSetting() {
  const [engine, setEngine] = useState<VoiceEngine>('system')
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [progress, setProgress] = useState<{ loaded: number; total: number } | null>(null)
  const [device, setDevice] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const e = getVoiceEngine()
    setEngine(e)
    if (e === 'natural') load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = async () => {
    setStatus('loading')
    kokoro.onProgress = (loaded, total) => setProgress({ loaded, total })
    try {
      setDevice(await kokoro.load())
      setStatus('ready')
    } catch (e) {
      setStatus('error')
      setError((e as Error).message)
    }
  }

  const choose = (e: VoiceEngine) => {
    setEngine(e)
    setVoiceEngine(e)
    if (e === 'natural' && status !== 'ready') load()
  }

  const sample = () => new Speaker('en').feed('This is how DocuMind reads answers aloud. Every answer still shows its sources on screen.', true)
  const mb = (b: number) => Math.round(b / 1_000_000)

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            onClick={() => choose(o.id)}
            aria-pressed={engine === o.id}
            className={cn(
              'rounded-2xl border bg-card p-4 text-left shadow-soft transition-all',
              engine === o.id ? 'border-ink/60 ring-3 ring-ink/8' : 'border-border hover:border-ink/25',
            )}
          >
            <span className="flex h-5 items-center justify-between text-sm font-medium">
              {o.label}
              {engine === o.id && <Check className="size-4" />}
            </span>
            <span className="mt-1.5 block text-[13.5px] leading-relaxed text-muted-foreground">{o.note}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 flex min-h-8 items-center gap-3 text-[13.5px] text-muted-foreground" aria-live="polite">
        {engine === 'natural' && status === 'loading' && (
          <>
            <Loader2 className="size-3.5 animate-spin" />
            <span>
              Downloading the voice{progress?.total ? ` · ${mb(progress.loaded)} / ${mb(progress.total)} MB` : '…'}
            </span>
            {progress?.total ? (
              <span className="h-1 w-32 overflow-hidden rounded-full bg-border/70">
                <span className="block h-full rounded-full bg-evidence transition-[width]" style={{ width: `${(100 * progress.loaded) / progress.total}%` }} />
              </span>
            ) : null}
          </>
        )}
        {engine === 'natural' && status === 'ready' && (
          <span>
            {device === 'webgpu'
              ? 'Ready · runs on your GPU (WebGPU), nothing is sent anywhere.'
              : 'Ready on your CPU (no WebGPU here): used for Read aloud. Live spoken answers keep the instant system voice, because the CPU is too slow to start them quickly.'}
          </span>
        )}
        {engine === 'natural' && status === 'error' && <span className="text-destructive">Couldn’t load the natural voice ({error}). The system voice is used instead.</span>}
        <button onClick={sample} className="ml-auto inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border px-2.5 py-1 text-[13.5px] text-foreground hover:bg-accent">
          <Play className="size-3" /> Play a sample
        </button>
      </div>
    </div>
  )
}
