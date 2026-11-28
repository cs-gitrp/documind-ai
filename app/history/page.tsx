'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, MessageSquare, Search, SearchX, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useWorkspace } from '@/lib/workspace'
import { deleteChatSession } from '@/lib/api'
import { dayBucket, formatTime, timeAgo } from '@/lib/format'
import { useConfirm } from '@/components/shared/confirm'
import { FileBadge, PageHeader, btn } from '@/components/shared/brand'
import { cn } from '@/lib/utils'
import type { SessionItem } from '@/lib/types'

export default function HistoryPage() {
  const { sessions, documents, loading, refresh } = useWorkspace()
  const confirm = useConfirm()
  const [q, setQ] = useState('')
  const [docFilter, setDocFilter] = useState('all')

  const docsWithChats = useMemo(() => {
    const ids = new Set(sessions.map((s) => s.documentId))
    return documents.filter((d) => ids.has(d.id))
  }, [sessions, documents])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return sessions.filter(
      (s) =>
        (docFilter === 'all' || s.documentId === docFilter) &&
        (!term || s.title.toLowerCase().includes(term) || s.documentName.toLowerCase().includes(term)),
    )
  }, [sessions, q, docFilter])

  const groups = useMemo(() => {
    const out: [string, SessionItem[]][] = []
    filtered.forEach((s) => {
      const b = dayBucket(s.updatedAt)
      const g = out.find(([k]) => k === b)
      if (g) g[1].push(s)
      else out.push([b, [s]])
    })
    return out
  }, [filtered])

  const totalMessages = sessions.reduce((n, s) => n + s.messageCount, 0)

  const remove = async (s: SessionItem) => {
    const ok = await confirm({
      title: 'Delete this conversation?',
      description: `“${s.title}” and its ${s.messageCount} messages will be permanently removed.`,
      confirmLabel: 'Delete',
      destructive: true,
    })
    if (!ok) return
    try {
      await deleteChatSession(s.id)
      if (sessionStorage.getItem('documind_session_id') === s.id) sessionStorage.removeItem('documind_session_id')
      await refresh()
      toast.success('Conversation deleted')
    } catch (e) {
      toast.error('Could not delete', { description: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8 px-4 py-8 sm:px-6 lg:px-10">
      <PageHeader
        eyebrow="History"
        title="Conversations"
        description={
          sessions.length
            ? `${sessions.length} conversation${sessions.length === 1 ? '' : 's'} · ${totalMessages} messages across ${docsWithChats.length} document${docsWithChats.length === 1 ? '' : 's'}`
            : 'Every question you ask is saved here, with the sources it was answered from.'
        }
      />

      {sessions.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search conversations…"
              className="h-9 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm shadow-soft outline-none transition focus:border-ink/40"
              aria-label="Search conversations"
            />
          </div>
          <select
            value={docFilter}
            onChange={(e) => setDocFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm shadow-soft outline-none focus:border-ink/40 sm:w-60"
            aria-label="Filter by document"
          >
            <option value="all">All documents</option>
            {docsWithChats.map((d) => (
              <option key={d.id} value={d.id}>
                {d.filename}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <MessageSquare className="size-5 text-muted-foreground" />
          <h2 className="font-medium">No conversations yet</h2>
          <p className="max-w-sm text-sm text-muted-foreground">Pick a document and ask your first question.</p>
          <Link href="/chat" className={cn(btn.primary, "mt-2")}>
            Start asking
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-14 text-center">
          <SearchX className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium">No conversations match</p>
        </div>
      ) : (
        <div className="space-y-8">
          {groups.map(([bucket, items]) => (
            <section key={bucket}>
              <h2 className="sticky top-0 z-10 mb-2 bg-background/90 py-1 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground backdrop-blur">
                {bucket}
              </h2>
              <ul className="space-y-1.5">
                {items.map((s, i) => (
                  <li
                    key={s.id}
                    className="group relative flex items-center gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-surface animate-in fade-in-0 fill-mode-both"
                    style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}
                  >
                    <Link href={`/chat?sessionId=${s.id}&docId=${s.documentId}`} className="absolute inset-0 rounded-lg" aria-label={`Open ${s.title}`} />
                    <FileBadge filename={s.documentName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{s.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {s.documentName} · {s.messageCount} messages
                      </p>
                    </div>
                    <span className="hidden text-xs text-muted-foreground sm:block" title={s.updatedAt.toLocaleString()}>
                      {bucket === 'Today' ? formatTime(s.updatedAt) : timeAgo(s.updatedAt)}
                    </span>
                    <button
                      onClick={() => remove(s)}
                      className="relative z-10 rounded-lg p-2 text-muted-foreground opacity-100 transition hover:bg-destructive/10 hover:text-destructive sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                      aria-label={`Delete ${s.title}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                    <ArrowUpRight className="hidden size-4 text-muted-foreground transition group-hover:text-foreground sm:block" />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
