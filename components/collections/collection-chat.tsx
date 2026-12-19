'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { getCollection } from '@/lib/api'
import { collectionHref } from '@/lib/collection-href'
import { plural } from '@/lib/format'
import type { CollectionDetail } from '@/lib/types'
import { FileStack } from './document-picker'

/** 2.1: the collection a chat asks across (null while loading or when the chat isn't a collection chat). */
export function useCollectionDetail(id: string) {
  const [c, setC] = useState<CollectionDetail | null>(null)
  useEffect(() => {
    setC(null)
    if (!id) return
    let live = true
    getCollection(id)
      .then((d) => live && setC(d))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [id])
  return c
}

/** The chat header's scope for a collection chat: links back to the collection's workspace. */
export function CollectionChatHeader({ id, c }: { id: string; c: CollectionDetail | null }) {
  return (
    <Link
      href={c ? collectionHref(c) : `/collections/${id}`}
      className="flex min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted"
      title="Open this collection"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
        <FolderOpen className="size-3.5 text-muted-foreground" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{c?.name ?? 'Collection'}</span>
        <span className="block text-[11px] text-muted-foreground">{c ? `${plural(c.documents, 'document')} · answers cite each by name` : 'Loading…'}</span>
      </span>
    </Link>
  )
}

const STARTERS = [
  { title: 'Compare', prompt: 'How do these documents differ on their main points?' },
  { title: 'Conflicts', prompt: 'Where do these documents contradict each other?' },
  { title: 'Each in brief', prompt: 'Summarise each document in two sentences, one by one.' },
  { title: 'Dates', prompt: 'List every date and deadline across these documents, with the file each comes from.' },
]

/** A new collection chat: what it covers, and questions that use more than one document. */
export function CollectionChatIntro({ c, onPick, onFill }: { c: CollectionDetail | null; onPick: (p: string) => void; onFill: (p: string) => void }) {
  return (
    <div className="flex min-h-full flex-col justify-center px-5 py-12 sm:px-8">
      <div className="mx-auto w-full max-w-2xl">
        <p className="label-mono">Asking across</p>
        {c ? (
          <div className="group mt-3 flex items-start gap-4">
            <FileStack docs={c.documentList} max={3} className="shrink-0" />
            <div className="min-w-0">
              <h1 className="truncate font-display text-[clamp(1.5rem,1.1rem+1.3vw,2.1rem)]">{c.name}</h1>
              <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                {plural(c.documents, 'document')}: {c.documentList.map((d) => d.filename).join(', ')}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-3 h-14 w-2/3 animate-pulse rounded-lg bg-muted" />
        )}
        <p className="label-mono mt-10">Start with</p>
        <ul className="mt-3 divide-y divide-border border-y border-border">
          {STARTERS.map((s, i) => (
            <li key={s.title} className="group flex items-center animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both" style={{ animationDelay: `${i * 50}ms` }}>
              <button onClick={() => onPick(s.prompt)} className="flex min-w-0 flex-1 flex-col gap-0.5 py-3 text-left sm:flex-row sm:items-baseline sm:gap-4">
                <span className="shrink-0 text-sm font-medium sm:w-28">{s.title}</span>
                <span className="text-sm text-muted-foreground transition-colors group-hover:text-foreground sm:truncate">{s.prompt}</span>
              </button>
              <button
                onClick={() => onFill(s.prompt)}
                className="ml-2 shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground opacity-0 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
