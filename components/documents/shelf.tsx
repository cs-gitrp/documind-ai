'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { plural } from '@/lib/format'
import { collectionHref } from '@/lib/collection-href'
import type { CollectionItem, DocumentItem } from '@/lib/types'
import { Cover, kindOf, titleOf } from './cover'

const SPINES = ['paper', 'ink', 'clay', 'ochre', 'slate', 'linen'] as const

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

/** As thick as it is long, and always the same colour and height, so a book can be found by its looks. */
function look(doc: DocumentItem) {
  const h = hash(doc.id)
  const t = Math.round(Math.min(96, 42 + Math.sqrt(doc.pages || 1) * 6))
  const tall = 244 + (h % 5) * 13
  return { t, tall, face: Math.round(tall / 1.32), spine: SPINES[(h >>> 7) % SPINES.length] }
}

export function Book({ doc, onOpen, dim, hit, i = 0, lean }: { doc: DocumentItem; onOpen: () => void; dim?: boolean; hit?: boolean; i?: number; lean?: boolean }) {
  const { t, tall, face, spine } = look(doc)
  const [near, setNear] = useState(false) // its first page is only fetched once it's being taken off the shelf
  const state = doc.status === 'processing' ? 'reading' : doc.status === 'indexed' ? undefined : 'failed'
  return (
    <button
      onClick={onOpen}
      onPointerEnter={() => setNear(true)}
      onFocus={() => setNear(true)}
      className={cn('book', dim && 'book-dim', hit && 'book-hit', lean && 'book-lean')}
      data-state={state}
      style={{ ['--t' as string]: `${t}px`, ['--tall' as string]: `${tall}px`, ['--face' as string]: `${face}px`, ['--i' as string]: i }}
      aria-label={`${titleOf(doc.filename)}, ${plural(doc.pages, 'page')}${state === 'reading' ? ', being read' : state ? ', could not be read' : ''}`}
    >
      <span className="book-box">
        <span className={cn('book-spine', `spine-${spine}`)}>
          <span className="book-bands" />
          <span className={cn('book-title', t < 48 && 'book-title-thin')}>{titleOf(doc.filename)}</span>
          <span className="book-kind">{kindOf(doc).slice(0, 4)}</span>
        </span>
        <span className="book-face">
          <Cover doc={doc} live={near} className="h-full w-full" />
        </span>
      </span>
    </button>
  )
}

/** The library standing up: a shelf for each collection, one for what isn't in any, and one for the samples. */
export function Shelves({
  documents,
  collections,
  match,
  onOpen,
}: {
  documents: DocumentItem[]
  collections: CollectionItem[]
  /** null: no search. Books that don't match step back instead of vanishing. */
  match: ((d: DocumentItem) => boolean) | null
  onOpen: (d: DocumentItem) => void
}) {
  const inOne = new Set(collections.flatMap((c) => c.documentIds))
  const shelves: { id: string; title: string; note: string; href?: string; docs: DocumentItem[] }[] = [
    { id: 'loose', title: collections.length ? 'Not in a collection' : 'Your documents', note: '', docs: documents.filter((d) => !d.demo && !inOne.has(d.id)) },
    ...collections.map((c) => ({ id: c.id, title: c.name, note: c.description, href: collectionHref(c), docs: documents.filter((d) => c.documentIds.includes(d.id)) })),
    { id: 'samples', title: 'Samples', note: 'Here for everyone to try', docs: documents.filter((d) => d.demo && !inOne.has(d.id)) },
  ].filter((s) => s.docs.length)

  return (
    <div className="bookcase">
      {shelves.map((s) => (
        <section key={s.id} aria-label={s.title} style={{ ['--need' as string]: `${Math.min(1100, s.docs.reduce((w, d) => w + look(d).t + 3, 250))}px` }}>
          <div className="shelf scrollbar-none">
            {s.docs.map((d, i) => {
              const hit = match?.(d)
              return <Book key={d.id} doc={d} i={i} onOpen={() => onOpen(d)} dim={match ? !hit : false} hit={!!hit} lean={i === s.docs.length - 1 && i > 1 && d.status === 'indexed'} />
            })}
          </div>
          <div className="plank" aria-hidden="true" />
          <header className="mt-4 flex items-baseline gap-3 px-2.5">
            {s.href ? (
              <Link href={s.href} className="group inline-flex items-baseline gap-2 text-[15px] font-medium hover:text-brand">
                {s.title} <ArrowRight className="size-3.5 translate-y-0.5 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-brand" />
              </Link>
            ) : (
              <h2 className="text-[15px] font-medium">{s.title}</h2>
            )}
            <span className="min-w-0 truncate text-[13px] text-muted-foreground">{s.note}</span>
          </header>
        </section>
      ))}
    </div>
  )
}
