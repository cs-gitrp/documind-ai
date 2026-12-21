'use client'

import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import { btn } from '@/components/shared/brand'
import './server-status.css'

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
 * While the free-tier backend sleeps or can't be reached: a sign that hangs from the top bar on two cords, like the
 * one on a library door. A status dot can't explain a one-minute wait; this says what's happening, how long it usually
 * takes, and (when it's taking too long) what to do. The page under it keeps working from what was saved.
 */
export function ServerWakeCard() {
  const { serverState, wakeSince, refresh } = useWorkspace()
  const elapsed = useElapsed(wakeSince)
  if (serverState !== 'waking' && serverState !== 'down') return null
  const down = serverState === 'down'
  const pct = Math.min(96, (elapsed / TYPICAL_WAKE_S) * 100)

  return (
    <div className="server-sign-rail" data-server-card>
      <div role={down ? 'alert' : 'status'} aria-live="polite" className={cn('server-sign', down && 'is-down')}>
        <span className="server-sign-cord left" aria-hidden="true" />
        <span className="server-sign-cord right" aria-hidden="true" />
        <div className="server-sign-plate">
          <div className="flex items-baseline justify-between gap-4">
            <p className="font-display text-[17px] leading-tight tracking-[-0.015em]">
              {down ? (
                <>
                  Can&rsquo;t reach the <span className="accent-word text-[1.08em]">server</span>
                </>
              ) : (
                <>
                  Waking the <span className="accent-word text-[1.08em]">server</span>
                </>
              )}
            </p>
            <span className="label-mono shrink-0 tabular-nums text-muted-foreground" aria-label={`${elapsed} seconds`}>
              {mmss(elapsed)}
            </span>
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
            {down
              ? 'It hasn’t answered for a while. It may be restarting after an update; DocuMind keeps trying every few seconds. What you saved earlier is still here to read.'
              : 'DocuMind runs on free hosting that sleeps when nobody has used it for a while. It usually starts in about a minute, and this page carries on by itself.'}
          </p>
          {down ? (
            <button onClick={() => refresh()} className={cn(btn.secondary, 'mt-3 h-8 text-xs')}>
              <RotateCcw className="size-3.5" /> Try again now
            </button>
          ) : (
            <div className="server-sign-stroke mt-3" aria-hidden="true">
              <span style={{ transform: `scaleX(${pct / 100})` }} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
