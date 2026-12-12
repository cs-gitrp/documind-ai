'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, createArtifact, getArtifact, getArtifactById } from './api'
import { waitingLabel } from './queue'
import type { Artifact } from './types'

export type ArtifactState<P> =
  | { status: 'idle' | 'loading' }
  | { status: 'working'; artifact: Artifact<P> }
  | { status: 'ready'; artifact: Artifact<P> & { payload: P } }
  | { status: 'failed'; message: string }

const POLL_MS = 1500

/**
 * A generated view of a document (brief, map, …): fetch the cached one, or start it and follow its
 * progress by polling (EventSource can't send the client-id header private documents need).
 */
export function useArtifact<P>(docId: string | undefined, kind: string, enabled: boolean, params?: Record<string, string>) {
  // A stable key, so a params object made on every render doesn't restart the request.
  const paramsKey = params ? JSON.stringify(params) : ''
  const [state, setState] = useState<ArtifactState<P>>({ status: 'idle' })
  const run = useRef(0)

  const follow = useCallback(async (start: Artifact<P>, token: number) => {
    let a = start
    while (run.current === token && (a.status === 'queued' || a.status === 'running')) {
      // R5: while it waits behind other jobs, say so (every panel shows artifact.progress).
      const waiting = a.status === 'queued' && !a.progress ? waitingLabel(a.queue_position) : undefined
      setState({ status: 'working', artifact: waiting ? { ...a, progress: { message: waiting } } : a })
      await new Promise((r) => setTimeout(r, POLL_MS))
      if (run.current !== token) return
      a = await getArtifactById<P>(a.id)
    }
    if (run.current !== token) return
    if (a.status === 'ready' && a.payload) setState({ status: 'ready', artifact: a as Artifact<P> & { payload: P } })
    else setState({ status: 'failed', message: a.error || 'Could not generate this view.' })
  }, [])

  const load = useCallback(
    async (opts: { retry?: boolean } = {}) => {
      if (!docId || !enabled) return
      const token = ++run.current
      setState({ status: 'loading' })
      try {
        const p = paramsKey ? (JSON.parse(paramsKey) as Record<string, string>) : undefined
        let a = opts.retry ? null : await getArtifact<P>(docId, kind, p)
        if (!a || a.status === 'failed') a = await createArtifact<P>(docId, kind, false, p)
        await follow(a, token)
      } catch (e) {
        if (run.current !== token) return
        setState({ status: 'failed', message: e instanceof ApiError ? e.message : 'Could not reach the server.' })
      }
    },
    [docId, kind, enabled, paramsKey, follow],
  )

  useEffect(() => {
    load()
    return () => {
      run.current++ // stop polling for the old document
    }
  }, [load])

  return { state, retry: () => load({ retry: true }) }
}
