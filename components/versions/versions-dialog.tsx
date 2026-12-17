'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, GitCompareArrows, Loader2, Search, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { getVersions, setPreviousVersion } from '@/lib/api'
import { plural, timeAgo } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { cn } from '@/lib/utils'
import { FileBadge, btn } from '@/components/shared/brand'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { DocumentItem, VersionInfo } from '@/lib/types'

/** Where to see what changed between a version and the one before it. */
export const changesHref = (docId: string, against?: string) => `/changes?doc=${docId}${against ? `&against=${against}` : ''}`

/**
 * 2.1 version compare: a document's versions as a timeline, and the one choice that builds the chain:
 * which document this one replaces. Only the owner's finished documents can be picked.
 */
export function VersionsDialog({ doc, open, onOpenChange }: { doc: DocumentItem; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { documents, refresh } = useWorkspace()
  const [chain, setChain] = useState<VersionInfo[] | null>(null)
  const [picking, setPicking] = useState(false)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setChain(null)
    setPicking(false)
    setQ('')
    getVersions(doc.id)
      .then(setChain)
      .catch(() => setChain([]))
  }, [open, doc.id])

  const me = chain?.find((v) => v.id === doc.id)
  const inChain = new Set(chain?.map((v) => v.id))
  const taken = new Set(documents.map((d) => d.previousId).filter(Boolean))
  const candidates = useMemo(() => {
    const term = q.trim().toLowerCase()
    return documents
      .filter((d) => !d.demo && d.status === 'indexed' && !inChain.has(d.id) && !taken.has(d.id))
      .filter((d) => !term || d.filename.toLowerCase().includes(term))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, q, chain])

  const link = async (previousId: string | null) => {
    setBusy(previousId ?? 'unlink')
    try {
      const next = await setPreviousVersion(doc.id, previousId)
      setChain(next)
      setPicking(false)
      await refresh()
      if (previousId) toast.success('Linked as a newer version', { description: 'Open “See what changed” to compare them.' })
    } catch (e) {
      toast.error('Could not link them', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Versions</DialogTitle>
          <DialogDescription>
            Link a document to the one it replaces, then see what changed between them: every edit, and which ones matter.
          </DialogDescription>
        </DialogHeader>

        {chain === null ? (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : (
          <ol className="relative space-y-1">
            {chain.length > 1 && <span className="absolute bottom-6 left-[19px] top-6 w-px bg-border" aria-hidden="true" />}
            {chain.map((v, i) => {
              const current = v.id === doc.id
              return (
                <li key={v.id} className="relative">
                  <div className={cn('flex items-center gap-3 rounded-lg px-1.5 py-2', current && 'bg-surface')}>
                    <span
                      className={cn(
                        'relative z-[1] flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] font-semibold tabular-nums',
                        current ? 'border-ink bg-ink text-ink-foreground' : 'border-border bg-card text-muted-foreground',
                      )}
                    >
                      v{i + 1}
                    </span>
                    <FileBadge filename={v.filename} type={v.fileType} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{v.filename}</span>
                      <span className="block text-[11px] text-muted-foreground">
                        {current ? 'This document · ' : ''}
                        {v.pages ? `${plural(v.pages, 'page')} · ` : ''}uploaded {timeAgo(v.uploaded)}
                      </span>
                    </span>
                    {i > 0 && (
                      <Link
                        href={changesHref(v.id, chain[i - 1].id)}
                        onClick={() => onOpenChange(false)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent"
                        title={`What changed from v${i} to v${i + 1}`}
                      >
                        <GitCompareArrows className="size-3.5" /> Changes
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        {chain && !picking && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {me?.previousId ? (
              <button onClick={() => link(null)} disabled={!!busy} className={cn(btn.ghost, 'h-8 text-xs')}>
                {busy === 'unlink' ? <Loader2 className="size-3.5 animate-spin" /> : <Unlink className="size-3.5" />} Unlink from the earlier version
              </button>
            ) : (
              <button onClick={() => setPicking(true)} className={btn.secondary}>
                Pick the version this replaces <ArrowRight className="size-4" />
              </button>
            )}
          </div>
        )}

        {picking && (
          <div className="space-y-2 border-t border-border pt-4 animate-in fade-in-0 slide-in-from-top-1">
            <p className="text-sm font-medium">“{doc.filename}” replaces…</p>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <label className="flex items-center gap-2 border-b border-border px-3">
                <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Filter your documents"
                  className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70"
                />
              </label>
              <ul className="max-h-60 overflow-y-auto p-1.5">
                {candidates.length === 0 && (
                  <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                    {q ? `Nothing matches “${q}”.` : 'No other finished documents of yours to link. Upload the earlier version first.'}
                  </li>
                )}
                {candidates.map((d) => (
                  <li key={d.id}>
                    <button
                      onClick={() => link(d.id)}
                      disabled={!!busy}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface disabled:opacity-60"
                    >
                      <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{d.filename}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {plural(d.pages, 'page')} · uploaded {timeAgo(d.uploadedAt)}
                        </span>
                      </span>
                      {busy === d.id && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <button onClick={() => setPicking(false)} className={cn(btn.ghost, 'h-8 text-xs')}>
              Cancel
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
