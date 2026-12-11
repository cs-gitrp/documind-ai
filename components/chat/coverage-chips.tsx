'use client'

import { Check, CircleDashed, Gauge } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Coverage } from '@/lib/types'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * R2: for a question with several parts, which ones the answer covers from the document and which it doesn't,
 * so a partial answer reads as partial. A confidence pill appears only once its calibration beats a constant
 * guess (services/coverage.py).
 */
export function CoverageChips({ coverage }: { coverage: Coverage }) {
  const parts = coverage.parts ?? []
  const c = coverage.confidence
  if (!parts.length && !c) return null
  const missing = parts.filter((p) => p.status === 'not_covered').length
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
      {parts.length > 0 && (
        <span className="mr-0.5 text-muted-foreground">
          {missing ? `Covers ${parts.length - missing} of ${parts.length} parts:` : 'Covers every part:'}
        </span>
      )}
      {parts.map((p) => (
        <span
          key={p.part}
          className={cn(
            'inline-flex max-w-[22rem] items-center gap-1 rounded-full border px-2 py-0.5',
            p.status === 'covered' ? 'border-success/40 text-foreground/85' : 'border-dashed border-border text-muted-foreground',
          )}
          title={p.status === 'covered' ? 'Answered from the document, with a citation' : 'The document doesn’t answer this part'}
        >
          {p.status === 'covered' ? <Check className="size-3 shrink-0 text-success" /> : <CircleDashed className="size-3 shrink-0" />}
          <span className="truncate">{cap(p.part)}</span>
          {p.status === 'not_covered' && <span className="shrink-0">· not in the document</span>}
        </span>
      ))}
      {c && (
        <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-muted-foreground" title={c.reasons.join('; ')}>
          <Gauge className="size-3" /> {cap(c.level)} confidence · {Math.round(c.p * 100)}%
        </span>
      )}
    </div>
  )
}
