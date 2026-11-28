'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { checkHealth, getChatSessions, getDocuments, getStorageStats } from './api'
import type { DocumentItem, SessionItem, StorageStats } from './types'

interface WorkspaceValue {
  documents: DocumentItem[]
  sessions: SessionItem[]
  storage: StorageStats | null
  loading: boolean
  online: boolean | null
  refresh: () => Promise<void>
  docName: (id: string) => string
}

const WorkspaceContext = createContext<WorkspaceValue | null>(null)

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [documents, setDocuments] = useState<DocumentItem[]>([])
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [storage, setStorage] = useState<StorageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [online, setOnline] = useState<boolean | null>(null)
  const inflight = useRef<Promise<void> | null>(null)

  const refresh = useCallback(() => {
    if (inflight.current) return inflight.current
    inflight.current = (async () => {
      try {
        const docs = await getDocuments()
        const names = Object.fromEntries(docs.map((d) => [d.id, d.filename]))
        const [sess, stats] = await Promise.all([
          getChatSessions(names).catch(() => [] as SessionItem[]),
          getStorageStats().catch(() => null),
        ])
        setDocuments(docs)
        setSessions(sess)
        setStorage(stats)
        setOnline(true)
      } catch {
        setOnline(await checkHealth())
      } finally {
        setLoading(false)
        inflight.current = null
      }
    })()
    return inflight.current
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  // While anything is indexing, poll so status badges update on their own.
  const anyProcessing = documents.some((d) => d.status === 'processing')
  useEffect(() => {
    if (!anyProcessing) return
    const t = setInterval(refresh, 2500)
    return () => clearInterval(t)
  }, [anyProcessing, refresh])

  // Retry quietly while the backend is unreachable.
  useEffect(() => {
    if (online !== false) return
    const t = setInterval(refresh, 8000)
    return () => clearInterval(t)
  }, [online, refresh])

  const value = useMemo<WorkspaceValue>(() => {
    const names = new Map(documents.map((d) => [d.id, d.filename]))
    return {
      documents,
      sessions,
      storage,
      loading,
      online,
      refresh,
      docName: (id) => names.get(id) || 'Removed document',
    }
  }, [documents, sessions, storage, loading, online, refresh])

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
