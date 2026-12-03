'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, LoaderCircle, RotateCcw } from 'lucide-react'
import { useWorkspace } from '@/lib/workspace'

const TYPICAL_WAKE_S = 60

function useElapsed(since: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (since == null) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [since])
  return since == null ? 0 : Math.max(0, Math.round((now - since) / 1000))
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Shown above the page while the free-tier backend is asleep or starting. A status dot
 * can't explain a one-minute wait; this says what's happening and how long it usually takes.
 */
export function ServerWakeCard() {
  const { serverState, wakeSince, refresh } = useWorkspace()
  const elapsed = useElapsed(wakeSince)
  if (serverState !== 'waking' && serverState !== 'down') return null

  if (serverState === 'down') {
    return (
      <div role="alert" className="sticky top-0 z-20 px-4 pt-4 sm:px-6">
        <div className="mx-auto flex max-w-3xl items-start gap-3 rounded-xl border border-destructive/30 bg-card p-4 shadow-raised">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Can&apos;t reach the server</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              It didn&apos;t respond after {mmss(elapsed)}. It may be restarting after an update. DocuMind keeps trying every few seconds.
            </p>
          </div>
          <button
            onClick={() => refresh()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium transition hover:bg-muted"
          >
            <RotateCcw className="size-3.5" /> Retry now
          </button>
        </div>
      </div>
    )
  }

  const pct = Math.min(95, (elapsed / TYPICAL_WAKE_S) * 100)
  return (
    <div role="status" aria-live="polite" className="sticky top-0 z-20 px-4 pt-4 sm:px-6">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-xl border border-border bg-card shadow-raised">
        <div className="flex items-start gap-3 p-4">
          <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin text-brand" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-medium">Waking up the server</p>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{mmss(elapsed)}</span>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              DocuMind runs on free hosting that sleeps when nobody has used it for a while. Starting it again usually takes
              about a minute; this page updates on its own when it&apos;s ready.
            </p>
          </div>
        </div>
        <div className="h-1 bg-muted" aria-hidden="true">
          <div className="h-full bg-brand transition-[width] duration-1000 ease-linear" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </div>
  )
}
