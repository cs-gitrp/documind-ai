'use client'

import { useMemo, useState } from 'react'
import { Check, Search } from 'lucide-react'
import { Cover, titleOf } from '@/components/documents/cover'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DocumentItem } from '@/lib/types'

/**
 * A searchable multi-select over the library, used to start a collection and to add to one.
 * Each one is its own cover, the whole of which is the button; the count and "select all shown" sit in one quiet bar.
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
    <div className={cn('overflow-hidden rounded-2xl border border-border bg-card', className)}>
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
      <ul className="grid max-h-[min(24rem,48vh)] grid-cols-3 gap-x-4 gap-y-5 overflow-y-auto p-4 scrollbar-thin sm:grid-cols-4" role="listbox" aria-multiselectable="true" aria-label="Documents">
        {shown.length === 0 && <li className="col-span-full py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</li>}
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
                title={added ? `${d.filename}: already here` : d.filename}
                className={cn('group block w-full rounded-sm text-left', added && 'cursor-default opacity-45')}
              >
                <span className="relative block">
                  <Cover doc={d} className={cn('sheet-lift', on && !added && 'cover-on ring-2 ring-brand ring-offset-2 ring-offset-card')} />
                  {on && (
                    <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground animate-in zoom-in-50">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="mt-2 block truncate text-[12px] leading-snug">{titleOf(d.filename)}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {added ? 'Already here' : d.status === 'indexed' ? `${plural(d.pages, 'page')}${d.demo ? ', sample' : ''}` : 'Being read'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
