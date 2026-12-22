'use client'

import { useEffect, useRef, useState } from 'react'
import { AudioLines, Check, Loader2, Mic, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { transcribeAudio } from '@/lib/api'
import { useFeature } from '@/lib/features'
import { audioFilename, startRecording, voiceSupported, type Recording } from '@/lib/voice/recorder'
import { liveText } from '@/lib/voice/live-words'

export interface Heard {
  text: string
  lang: string
  /** when the user finished speaking (performance.now()), for time-to-first-audio */
  t0: number
  /** speech-to-text time */
  heardMs: number
}

/** T1: click the mic, speak, click ✓. T2: the waveform button starts a hands-free conversation. */
export function VoiceControls({
  disabled,
  docId,
  onHeard,
  onHandsFree,
  onDraft,
}: {
  disabled?: boolean
  /** the open document: its terms help the speech-to-text get identifiers right */
  docId?: string
  onHeard: (h: Heard) => void
  onHandsFree: () => void
  /** their words while they speak, for the question box ('' to clear it) */
  onDraft?: (text: string) => void
}) {
  const enabled = useFeature('voice')
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'transcribing'>('idle')
  const [level, setLevel] = useState(0)
  const [secs, setSecs] = useState(0)
  const rec = useRef<Recording | null>(null)
  const words = useRef<ReturnType<typeof liveText> | null>(null)
  const stopWords = () => {
    words.current?.stop()
    words.current = null
  }
  const supported = typeof window === 'undefined' ? true : voiceSupported()

  useEffect(() => {
    if (state !== 'recording') return
    const started = performance.now()
    let raf = 0
    const tick = () => {
      setLevel(rec.current?.level() ?? 0)
      setSecs(Math.floor((performance.now() - started) / 1000))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state])

  useEffect(() => () => {
    rec.current?.cancel()
    stopWords()
  }, [])

  if (!enabled || !supported) return null

  const start = async () => {
    setState('starting')
    try {
      rec.current = await startRecording(() => finish())
      setState('recording')
      if (onDraft) {
        words.current = liveText({ lang: 'en', docId, audio: () => rec.current?.snapshot() ?? null, onText: (t) => rec.current && t && onDraft(t) })
        words.current.begin()
      }
    } catch (e) {
      setState('idle')
      const denied = (e as Error).name === 'NotAllowedError'
      toast.error(denied ? 'Microphone access is blocked' : 'No microphone found', {
        description: denied ? 'Allow the microphone for this site in your browser, then try again.' : undefined,
      })
    }
  }

  const finish = async () => {
    const r = rec.current
    if (!r) return
    rec.current = null
    stopWords()
    setState('transcribing')
    const blob = await r.stop()
    const t0 = performance.now()
    try {
      const res = await transcribeAudio(blob, audioFilename(blob), docId)
      if (!res.text) {
        toast.message('Didn’t catch that', { description: 'Try again a little closer to the microphone.' })
        return
      }
      onDraft?.('')
      onHeard({ text: res.text, lang: res.language === 'hi' ? 'hi' : 'en', t0, heardMs: Math.round(performance.now() - t0) })
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setState('idle')
    }
  }

  const cancel = () => {
    rec.current?.cancel()
    rec.current = null
    stopWords()
    onDraft?.('')
    setState('idle')
  }

  if (state === 'recording' || state === 'transcribing') {
    return (
      <div className="flex h-8 items-center gap-2 rounded-lg bg-surface pl-2.5 pr-1 text-xs" aria-live="polite">
        {state === 'recording' ? (
          <>
            <span className="size-2 animate-pulse rounded-full bg-destructive" aria-hidden="true" />
            <span className="flex h-4 items-center gap-[2px]" aria-hidden="true">
              {[0.6, 1, 0.75, 0.9, 0.5].map((k, i) => (
                <span key={i} className="w-[3px] rounded-full bg-foreground/70 transition-[height] duration-75" style={{ height: `${Math.max(3, level * 16 * k)}px` }} />
              ))}
            </span>
            <span className="w-8 font-mono tabular-nums text-muted-foreground">0:{String(secs).padStart(2, '0')}</span>
            <button onClick={cancel} className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Cancel recording">
              <X className="size-3.5" />
            </button>
            <button onClick={finish} className="rounded-md bg-ink p-1 text-ink-foreground hover:bg-ink/85" aria-label="Done, ask this">
              <Check className="size-3.5" />
            </button>
          </>
        ) : (
          <span className="flex items-center gap-1.5 pr-2 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Listening back…
          </span>
        )}
      </div>
    )
  }

  return (
    <>
      <button
        onClick={onHandsFree}
        disabled={disabled}
        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
        aria-label="Start a voice conversation"
        title="Voice conversation: talk, listen, talk again. No buttons."
      >
        <AudioLines className="size-4" />
      </button>
      <button
        onClick={start}
        disabled={disabled || state === 'starting'}
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40',
        )}
        aria-label="Ask by voice"
        title="Ask by voice"
      >
        <Mic className="size-4" />
      </button>
    </>
  )
}
