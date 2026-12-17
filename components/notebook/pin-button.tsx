'use client'

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'
import { Pin } from 'lucide-react'
import { toast } from 'sonner'
import { createPin, deletePin, listPins, type PinTarget } from '@/lib/api'
import { useFeature } from '@/lib/features'
import { cn } from '@/lib/utils'
import type { PinItem } from '@/lib/types'

/** Which notebook pins made here go to: a collection's, or the general one (null). */
const Scope = createContext<string | null>(null)

export function PinScope({ collectionId, children }: { collectionId?: string | null; children: React.ReactNode }) {
  return <Scope.Provider value={collectionId || null}>{children}</Scope.Provider>
}

// One shared list of the caller's pins for the page, so every button knows what's pinned without its own request.
let pins: PinItem[] | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const notebookStore = {
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },
  get: () => pins,
  load(force = false) {
    if (loading && !force) return loading
    loading = listPins()
      .then((p) => {
        pins = p
        emit()
      })
      .catch(() => {
        pins = pins ?? []
        emit()
      })
    return loading
  },
  set(next: PinItem[]) {
    pins = next
    emit()
  },
}

export function usePins() {
  const value = useSyncExternalStore(notebookStore.subscribe, notebookStore.get, () => null)
  useEffect(() => {
    if (value === null) notebookStore.load()
  }, [value])
  return value
}

const keyOf = (t: PinTarget) => (t.kind === 'answer' ? `a:${t.messageId}` : `p:${t.docId}:${t.chunkId}`)
const pinKey = (p: PinItem) => (p.kind === 'answer' ? `a:${p.messageId}` : `p:${p.docId}:${p.chunkId}`)

/** Pin an answer or a passage to the notebook (or unpin it). Hidden when the server has no notebook. */
export function PinButton({ target, className, label = false }: { target: PinTarget; className?: string; label?: boolean }) {
  const on = useFeature('notebook')
  const scope = useContext(Scope)
  const all = usePins()
  if (!on) return null
  const key = keyOf(target)
  const pinned = all?.find((p) => pinKey(p) === key && p.collectionId === scope)

  const toggle = async () => {
    try {
      if (pinned) {
        notebookStore.set((notebookStore.get() ?? []).filter((p) => p.id !== pinned.id))
        await deletePin(pinned.id)
        toast('Unpinned')
      } else {
        const p = await createPin(target, scope)
        notebookStore.set([p, ...(notebookStore.get() ?? []).filter((x) => x.id !== p.id)])
        toast.success('Pinned to your notebook', {
          action: { label: 'Open notebook', onClick: () => (window.location.href = scope ? `/notebook?collection=${scope}` : '/notebook') },
        })
      }
    } catch (e) {
      notebookStore.load(true)
      toast.error(pinned ? 'Could not unpin' : 'Could not pin', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const what = target.kind === 'answer' ? 'answer' : 'passage'
  return (
    <button
      onClick={toggle}
      className={cn(
        'inline-flex items-center justify-center gap-1 rounded-md transition-colors hover:bg-accent hover:text-foreground',
        label ? 'h-7 px-2 text-[11px] font-medium' : 'size-7',
        pinned ? 'text-foreground' : 'text-muted-foreground',
        className,
      )}
      aria-label={pinned ? `Unpin this ${what}` : `Pin this ${what} to your notebook`}
      aria-pressed={!!pinned}
      title={pinned ? 'Pinned: click to unpin' : 'Pin to notebook'}
    >
      <Pin className={cn('size-3.5', pinned && 'fill-current')} />
      {label && (pinned ? 'Pinned' : 'Pin')}
    </button>
  )
}
