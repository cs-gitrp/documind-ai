'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CLAIMED_EVENT } from './account'
import { checkHealth, getChatSessions, getDocuments, getStorageStats, savedRead } from './api'
import { refreshFeatures } from './features'
import { plural } from './format'
import type { DocumentItem, SessionItem, StorageStats } from './types'

/**
 * connecting: first check in flight
 * waking:     the backend didn't answer; the free host is probably starting it (about a minute)
 * ready:      answering
 * down:       still no answer after WAKE_GIVE_UP_MS
 */
export type ServerState = 'connecting' | 'waking' | 'ready' | 'down'

const WAKE_GIVE_UP_MS = 3 * 60 * 1000
const POLL_WAKING_MS = 3000
const POLL_DOWN_MS = 15000

interface WorkspaceValue {
  documents: DocumentItem[]
  sessions: SessionItem[]
  storage: StorageStats | null
  loading: boolean
  /** true when ready, false when down, null while connecting or waking (kept for older callers) */
  online: boolean | null
  serverState: ServerState
  /** when the current wake-up started (ms epoch), while waking or down */
  wakeSince: number | null
  refresh: () => Promise<void>
  docName: (id: string) => string
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [storage, setStorage] = useState<StorageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [serverState, setServerState] = useState<ServerState>('connecting')
  const [wakeSince, setWakeSince] = useState<number | null>(null)
  const stateRef = useRef<{ state: ServerState; since: number | null }>({ state: 'connecting', since: null })
  const inflight = useRef<Promise<void> | null>(null)

  const setState = useCallback((state: ServerState, since: number | null) => {
    const prev = stateRef.current.state
    stateRef.current = { state, since }
    setServerState(state)
    setWakeSince(since)
    if (state === 'ready' && prev !== 'ready') refreshFeatures()     // what the server can do, now that it answers
    if (state === 'ready' && (prev === 'waking' || prev === 'down')) {
      toast.success('Server is ready', { description: 'Everything is available again.' })
    }
  }, [])

  const refresh = useCallback(() => {
    if (inflight.current) return inflight.current
    inflight.current = (async () => {
      let shown = false
      try {
        const docs = await getDocuments()
        const saved = savedRead.last
        const names = Object.fromEntries(docs.map((d) => [d.id, d.filename]))
        const [sess, stats] = await Promise.all([
          getChatSessions(names).catch(() => [] as SessionItem[]),
          getStorageStats().catch(() => null),
        ])
        setDocuments(docs)
        setSessions(sess)
        setStorage(stats)
        shown = true
        // A library the offline worker saved is shown, but it isn't the server answering: check before saying Connected
        if (!saved || (await checkHealth())) setState('ready', null)
        else {
          const since = stateRef.current.since ?? Date.now()
          setState(Date.now() - since > WAKE_GIVE_UP_MS ? 'down' : 'waking', since)
        }
      } catch {
        if (await checkHealth()) {
          setState('ready', null)
        } else {
          const since = stateRef.current.since ?? Date.now()
          setState(Date.now() - since > WAKE_GIVE_UP_MS ? 'down' : 'waking', since)
        }
      } finally {
        // Keep "loading" while the server wakes, so pages show skeletons instead of
        // claiming the library is empty.
        // (a saved library is real content: show it while the server wakes)
        if (shown || stateRef.current.state === 'ready' || stateRef.current.state === 'down') setLoading(false)
        inflight.current = null
      }
    })()
    return inflight.current
  }, [setState])

  useEffect(() => {
    refresh()
  }, [refresh])

  // A1: on sign-in, this browser's documents move into the account; show them and say so.
  useEffect(() => {
    const onClaimed = (e: Event) => {
      const n = (e as CustomEvent<number>).detail
      toast.success(`${plural(n, 'document')} from this browser moved into your account`, {
        description: 'They now appear wherever you sign in.',
      })
      refresh()
    }
    window.addEventListener(CLAIMED_EVENT, onClaimed)
    return () => window.removeEventListener(CLAIMED_EVENT, onClaimed)
  }, [refresh])

  // While anything is indexing, poll so status badges update on their own.
  const anyProcessing = documents.some((d) => d.status === 'processing')
  useEffect(() => {
    if (!anyProcessing) return
    const t = setInterval(refresh, 2500)
    return () => clearInterval(t)
  }, [anyProcessing, refresh])

  // While the backend is waking, check often; once it's considered down, back off.
  useEffect(() => {
    if (serverState !== 'waking' && serverState !== 'down') return
    const t = setInterval(refresh, serverState === 'waking' ? POLL_WAKING_MS : POLL_DOWN_MS)
    return () => clearInterval(t)
  }, [serverState, refresh])

  const value = useMemo<WorkspaceValue>(() => {
    const names = new Map(documents.map((d) => [d.id, d.filename]))
    return {
      documents,
      sessions,
      storage,
      loading,
      online: serverState === 'ready' ? true : serverState === 'down' ? false : null,
      serverState,
      wakeSince,
      refresh,
      docName: (id) => names.get(id) || 'Removed document',
    }
  }, [documents, sessions, storage, loading, serverState, wakeSince, refresh])

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
