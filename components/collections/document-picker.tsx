'use client'

import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { FileBadge } from '@/components/shared/brand'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DocumentItem } from '@/lib/types'

/**
 * A searchable multi-select over the library, used to start a collection and to add to one.
 * Rows are whole-row toggles (no tiny checkbox to aim for); the count and "select all shown" sit in one quiet bar.
 */
export function DocumentPicker({
  documents,
  selected,
  onChange,
  exclude = [],
  className,
}: {
  documents: DocumentItem[]
  selected: string[]
  onChange: (ids: string[]) => void
  /** already in the collection: listed as added, not selectable */
  exclude?: string[]
  className?: string
}) {
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    return documents.filter((d) => !term || d.filename.toLowerCase().includes(term))
  }, [documents, q])
  const open = shown.filter((d) => !exclude.includes(d.id))
  const allShown = open.length > 0 && open.every((d) => selected.includes(d.id))

  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const toggleAll = () =>
    onChange(allShown ? selected.filter((id) => !open.some((d) => d.id === id)) : [...new Set([...selected, ...open.map((d) => d.id)])])

  if (documents.length === 0) {
    return (
      <div className={cn('rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground', className)}>
        Your library is empty. Upload documents, then add them here.
      </div>
    )
  }

  return (
    <div className={cn('overflow-hidden rounded-xl border border-border bg-card', className)}>
      <div className="flex items-center gap-2 border-b border-border px-3">
        <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${plural(documents.length, 'document')}`}
          aria-label="Filter documents"
          className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
        />
        {open.length > 1 && (
          <button type="button" onClick={toggleAll} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            {allShown ? 'Clear' : 'Select all'}
          </button>
        )}
      </div>
      <ul className="max-h-[min(18rem,45vh)] overflow-y-auto p-1.5" role="listbox" aria-multiselectable="true" aria-label="Documents">
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</li>}
        {shown.map((d) => {
          const added = exclude.includes(d.id)
          const on = added || selected.includes(d.id)
          return (
            <li key={d.id}>
              <button
                type="button"
                role="option"
                aria-selected={on}
                disabled={added}
                onClick={() => toggle(d.id)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors',
                  added ? 'cursor-default opacity-60' : 'hover:bg-surface',
                  on && !added && 'bg-surface',
                )}
              >
                <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{d.filename}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {added ? 'Already in this collection' : d.status === 'indexed' ? plural(d.pages, 'page') : 'Still processing'}
                    {d.demo && !added ? ' · sample' : ''}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                    on ? 'border-ink bg-ink text-ink-foreground' : 'border-border bg-card',
                  )}
                >
                  {on && <Check className="size-3" strokeWidth={3} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Overlapping file badges: a collection's contents at a glance. */
export function FileStack({
  docs,
  max = 4,
  size = 'md',
  className,
}: {
  docs: { filename: string; fileType?: string }[]
  max?: number
  size?: 'md' | 'lg'
  className?: string
}) {
  const extra = docs.length - max
  return (
    <span className={cn('flex items-end', className)} aria-hidden="true">
      {docs.slice(0, max).map((d, i) => (
        <span
          key={i}
          className={cn('inline-flex transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-[calc(var(--i)*5px)]', i > 0 && (size === 'lg' ? '-ml-5' : '-ml-3.5'))}
          style={{ '--i': i } as React.CSSProperties}
        >
          <FileBadge filename={d.filename} type={d.fileType} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span className="-ml-2 mb-0.5 rounded-full border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground shadow-soft">
          +{extra}
        </span>
      )}
    </span>
  )
}
