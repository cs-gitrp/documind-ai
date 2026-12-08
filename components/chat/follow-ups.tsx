'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, CornerDownRight } from 'lucide-react'
import { getFollowups } from '@/lib/api'
import { useFeature } from '@/lib/features'
import type { FollowUps as FollowUpsData } from '@/lib/types'

// Suggestions are computed once per answer on the server; keep them for the page's lifetime too.
const cache = new Map<string, FollowUpsData>()

/**
 * C1: 2-3 next questions under the latest answer, each checked to be answerable from the document.
 * After a refusal they're "Try instead" questions the document does answer, so it's never a dead end.
 */
export function FollowUps({
  messageId,
  onPick,
  stick = false,
}: {
  messageId: string
  onPick: (q: string) => void
  /** The reader is at the bottom of the chat: bring the chips into view when they arrive. */
  stick?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  const enabled = useFeature('followups')
  const [data, setData] = useState<FollowUpsData | null>(cache.get(messageId) ?? null)
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!enabled || cache.has(messageId)) return
    let alive = true
    const t = setTimeout(() => alive && setSlow(true), 400) // skeleton only if it isn't instant
    getFollowups(messageId)
      .then((d) => {
        cache.set(messageId, d)
        if (alive) setData(d)
      })
      .catch(() => alive && setData({ kind: 'next', questions: [] }))
      .finally(() => clearTimeout(t))
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [enabled, messageId])

  const shown = !!data?.questions.length
  useEffect(() => {
    if (shown && stick) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  if (!enabled) return null
  if (!data) {
    return slow ? (
      <div className="flex flex-wrap gap-2 pl-1" aria-hidden="true">
        {[180, 220, 160].map((w) => (
          <span key={w} className="h-8 animate-pulse rounded-full bg-muted" style={{ width: w }} />
        ))}
      </div>
    ) : null
  }
  if (!data.questions.length) return null

  return (
    <div ref={ref} className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300 scroll-mb-6">
      <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <CornerDownRight className="size-3.5" />
        {data.kind === 'recovery' ? 'The document doesn’t cover that. It does answer:' : 'Ask next'}
      </p>
      <div className="flex flex-wrap gap-2">
        {data.questions.map((q) => (
          <button
            key={q}
            onClick={() => onPick(q)}
            className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-left text-[13px] text-foreground/85 shadow-soft transition-colors hover:border-ink/25 hover:text-foreground"
          >
            <span className="truncate">{q}</span>
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-px group-hover:translate-x-px" />
          </button>
        ))}
      </div>
    </div>
  )
}
