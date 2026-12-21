'use client'

import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getReadingLevel, setReadingLevel, type ReadingLevel } from '@/lib/reading-level'

const OPTIONS: { id: ReadingLevel; label: string; sample: string }[] = [
  { id: 'simple', label: 'Simple', sample: 'Short sentences and everyday words; terms are explained the first time.' },
  { id: 'standard', label: 'Standard', sample: 'Clear answers in the document’s own terms.' },
  { id: 'expert', label: 'Expert', sample: 'Compact and precise: exact figures, conditions and section references.' },
]

/** U2: the reading level answers are written at. The facts and citations are the same at every level. */
export function ReadingLevelSetting() {
  const [level, setLevel] = useState<ReadingLevel>('standard')
  useEffect(() => setLevel(getReadingLevel()), [])
  return (
    <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Reading level">
      {OPTIONS.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={level === o.id}
          onClick={() => {
            setLevel(o.id)
            setReadingLevel(o.id)
          }}
          className={cn(
            'rounded-lg border p-3 text-left transition-colors',
            level === o.id ? 'border-ink bg-card shadow-soft' : 'border-border hover:bg-surface',
          )}
        >
          <span className="flex items-center gap-1.5 text-sm font-medium">
            {o.label}
            {level === o.id && <Check className="size-3.5" />}
          </span>
          <span className="mt-1 block text-[13.5px] leading-relaxed text-muted-foreground">{o.sample}</span>
        </button>
      ))}
    </div>
  )
}
