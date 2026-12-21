'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { getCollection } from '@/lib/api'
import { collectionHref } from '@/lib/collection-href'
import { plural } from '@/lib/format'
import type { CollectionDetail } from '@/lib/types'
import './folder.css'
import { useWorkspace } from '@/lib/workspace'
import { Openings } from '@/components/chat/document-brief'
import { Rise } from '@/components/shared/rise'
import { Folder } from './folder'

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
    <Link href={c ? collectionHref(c) : `/collections/${id}`} className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-accent" title="Open this collection">
      <FolderOpen className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate text-[14.5px] font-medium">{c?.name ?? 'Collection'}</span>
      {c && <span className="hidden shrink-0 text-[13px] text-muted-foreground md:inline">{plural(c.documents, 'document')}</span>}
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
  const { documents } = useWorkspace()
  const docs = documents.filter((d) => c?.documentList.some((x) => x.id === d.id))
  return (
    <div className="mx-auto grid w-full max-w-[66rem] items-center gap-x-14 gap-y-8 px-5 py-12 sm:px-8 md:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:py-20">
      <div className="group">
        <Folder id={c?.id ?? ''} docs={docs} blank={!c}>
          <p className="truncate font-display text-[1.5rem]">{c?.name ?? ''}</p>
        </Folder>
      </div>
      <div className="min-w-0">
        <h1 className="font-display text-[clamp(1.9rem,1.2rem+2.2vw,3.1rem)]">
          <Rise text={'Ask them all\n*at once*'} />
        </h1>
        <p className="mt-3 text-[15px] text-muted-foreground">{c ? `One question searches ${plural(c.documents, 'document')}, and the answer says which file each part came from.` : 'Opening the folder…'}</p>
        <Openings items={STARTERS.map((x) => x.prompt)} onPick={onPick} onFill={onFill} />
      </div>
    </div>
  )
}
