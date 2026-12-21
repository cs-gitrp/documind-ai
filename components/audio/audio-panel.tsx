'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, Headphones, Loader2, RotateCcw, ScanText, X } from 'lucide-react'
import { ApiError, getArtifactFile } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import type { AudioOverviewData } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'
import { cn } from '@/lib/utils'
import { Leafing } from '@/components/shared/leafing'
import { titleOf } from '@/components/documents/cover'

const SPEEDS = [1, 1.25, 1.5]

function clock(s: number) {
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

/**
 * S6: a short two-voice conversation about the document. The transcript follows the audio, a line can be
 * clicked to jump there, and every answer links to the passage it came from.
 */
export function AudioPanel({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  const { state, retry } = useArtifact<AudioOverviewData>(docId, 'audio', true)
  const viewer = useOpenSource()
  const audio = useRef<HTMLAudioElement>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [now, setNow] = useState(0)
  const [speed, setSpeed] = useState(1)
  const lineRefs = useRef<(HTMLLIElement | null)[]>([])
  const artifactId = state.status === 'ready' ? state.artifact.id : null

  // The MP3 is fetched with the client-id header (private documents) and played from a blob URL.
  useEffect(() => {
    if (!artifactId) return
    let url: string | null = null
    let live = true
    setLoadError(null)
    getArtifactFile(artifactId)
      .then((blob) => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch((e) => live && setLoadError(e instanceof ApiError ? e.message : 'Could not load the audio.'))
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
      setSrc(null)
    }
  }, [artifactId])

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = speed
  }, [speed, src])

  const lines = state.status === 'ready' ? state.artifact.payload.lines : []
  const active = lines.findIndex((ln, i) => now >= ln.start && now < (lines[i + 1]?.start ?? Infinity))

  useEffect(() => {
    if (active >= 0 && audio.current && !audio.current.paused) lineRefs.current[active]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [active])

  const seek = (t: number) => {
    if (!audio.current) return
    audio.current.currentTime = t
    setNow(t)
    void audio.current.play().catch(() => {})
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <Headphones className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Listen to <span className="text-muted-foreground">{titleOf(filename)}</span></p>
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close the audio overview">
          <X className="size-4" />
        </button>
      </div>
      {state.status === 'ready' ? (
        (() => {
          const { duration_s, stats } = state.artifact.payload
          return (
            <>
              <div className="space-y-2 border-b border-border px-5 py-3">
                {loadError ? (
                  <p className="text-sm text-muted-foreground">{loadError}</p>
                ) : src ? (
                  <audio
                    ref={audio}
                    src={src}
                    controls
                    preload="auto"
                    className="w-full"
                    onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
                    onSeeked={(e) => setNow(e.currentTarget.currentTime)}
                    aria-label={`Audio overview of ${filename}`}
                  />
                ) : (
                  <div className="flex h-[54px] items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Loading the audio…
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>{clock(duration_s)} · two voices, read by a speech model</span>
                  <div className="ml-auto flex items-center gap-1" role="group" aria-label="Playback speed">
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        onClick={() => setSpeed(s)}
                        aria-pressed={speed === s}
                        className={cn('rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground', speed === s && 'bg-muted font-medium text-foreground')}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>
                  {src && (
                    <a href={src} download={`${filename.replace(/\.[^.]+$/, '')} - overview.mp3`} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground">
                      <Download className="size-3.5" /> MP3
                    </a>
                  )}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                <ol className="mx-auto max-w-2xl space-y-1.5" aria-label="Transcript">
                  {lines.map((ln, i) => (
                    <li
                      key={i}
                      ref={(el) => {
                        lineRefs.current[i] = el
                      }}
                      aria-current={i === active ? 'true' : undefined}
                      className={cn('group rounded-lg px-3 py-2 transition-colors', i === active ? 'bg-muted' : 'hover:bg-muted/50')}
                    >
                      <button onClick={() => seek(ln.start)} className="block w-full text-left" title={`Play from ${clock(ln.start)}`}>
                        <span className="mb-0.5 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          {ln.speaker === 'host' ? 'Host' : 'Guest'}
                          <span className="font-normal normal-case tabular-nums">{clock(ln.start)}</span>
                        </span>
                        <span className={cn('text-sm leading-relaxed', ln.speaker === 'host' && 'text-muted-foreground')}>{ln.text}</span>
                      </button>
                      {ln.cites.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1 text-xs text-muted-foreground">
                          {ln.cites.map((c, j) =>
                            viewer ? (
                              <button key={j} onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-background hover:text-foreground">
                                <ScanText className="size-3.5" /> Page {c.page}
                              </button>
                            ) : (
                              <span key={j} className="px-1.5">Page {c.page}</span>
                            ),
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
                <p className="mx-auto mt-5 max-w-2xl text-center text-[11px] text-muted-foreground">
                  Written from {stats.passages} of {stats.of} passages; each answer was checked against the passages it cites
                  {(() => {
                    const n = stats.dropped_unsupported + stats.dropped_uncited
                    return n > 0 ? `; ${n} unsupported ${n === 1 ? 'exchange was' : 'exchanges were'} left out.` : '.'
                  })()}{' '}
                  The voices are synthetic.
                </p>
              </div>
            </>
          )
        })()
      ) : state.status === 'failed' ? (
        <div className="flex flex-col items-center gap-3 pt-16 text-center text-sm text-muted-foreground">
          <p>{state.message}</p>
          <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-foreground hover:bg-muted">
            <RotateCcw className="size-3.5" /> Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 px-6 pt-16 text-center text-sm text-muted-foreground" aria-live="polite">
          <Leafing />
          <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Making the overview…' : 'Making the overview…'}</p>
          <p className="text-xs">A first overview takes a minute or two: the script is written and checked, then recorded.</p>
        </div>
      )}
    </div>
  )
}
