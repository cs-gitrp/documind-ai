'use client'

import { PhoneOff } from 'lucide-react'
import { cn } from '@/lib/utils'

export type HandsFreeState = 'loading' | 'listening' | 'hearing' | 'thinking' | 'speaking'

const LABEL: Record<HandsFreeState, string> = {
  loading: 'Getting the microphone ready…',
  listening: 'Listening. Ask anything about the document.',
  hearing: 'Hearing you…',
  thinking: 'Looking it up…',
  speaking: 'Answering. Talk to interrupt.',
}

/** T2: the hands-free conversation strip above the composer: state, what was heard, and an end button. */
export function HandsFreePanel({ state, heard, hearing, onEnd }: { state: HandsFreeState; heard: string; /** their words, as they say them */ hearing?: string; onEnd: () => void }) {
  return (
    <div className="mx-auto mb-2 flex w-full max-w-3xl items-center gap-3 rounded-xl border border-border bg-card px-3.5 py-2.5 shadow-raised animate-in fade-in-0 slide-in-from-bottom-2 duration-200" role="status" aria-live="polite">
      <span className="relative flex size-9 shrink-0 items-center justify-center" aria-hidden="true">
        <span
          className={cn(
            'absolute inset-0 rounded-full bg-evidence/25',
            (state === 'hearing' || state === 'speaking') && 'animate-ping',
            state === 'thinking' && 'animate-pulse',
          )}
        />
        <span className={cn('relative size-4 rounded-full', state === 'hearing' ? 'bg-destructive' : state === 'speaking' ? 'bg-evidence' : 'bg-foreground/60')} />
      </span>
      <span className="min-w-0 flex-1">
        {hearing ? (
          // their words as they come, the newest at the end and always in view
          <span className="hearing block text-[15px] font-medium leading-snug" aria-live="off">
            <span><bdi>“{hearing}</bdi></span>
            <i aria-hidden="true" />
          </span>
        ) : (
          <span className="block text-sm font-medium">{LABEL[state]}</span>
        )}
        {heard && !hearing && <span className="block truncate text-xs text-muted-foreground">You said: “{heard}”</span>}
      </span>
      <button onClick={onEnd} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs hover:bg-accent" aria-label="End voice conversation">
        <PhoneOff className="size-3.5" /> End
      </button>
    </div>
  )
}
