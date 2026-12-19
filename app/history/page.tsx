'use client'

import './history.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Download, Loader2, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { useWorkspace } from '@/lib/workspace'
import { deleteChatSession, downloadMarkdown, getChatSession, searchEverything, type SearchResults } from '@/lib/api'
import { dayBucket, formatDay, formatTime, plural, timeAgo } from '@/lib/format'
import { useConfirm } from '@/components/shared/confirm'
import { btn } from '@/components/shared/brand'
import { Page } from '@/components/shared/page'
import { Rise } from '@/components/shared/rise'
import { Markdown } from '@/components/chat/markdown'
import { Marked } from '@/components/documents/library-view'
import { cn } from '@/lib/utils'
import type { SessionItem } from '@/lib/types'
import { Choice } from '@/components/ui/choice'

const DAY = 86400000
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
const hrefOf = (s: SessionItem) => `/chat?sessionId=${s.id}&docId=${s.documentId}`

type Row = { role: 'user' | 'assistant'; content: string }

/** The logbook: every conversation by day, with the one you point at open beside the list. */
export default function HistoryPage() {
  const { sessions, documents, loading, refresh } = useWorkspace()
  const confirm = useConfirm()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [docFilter, setDocFilter] = useState('all')
  const [day, setDay] = useState<string | null>(null)
  const [at, setAt] = useState<string | null>(null)
  const [found, setFound] = useState<SearchResults | null>(null)
  const search = useRef<HTMLInputElement>(null)

  const docsWithChats = useMemo(() => {
    const ids = new Set(sessions.map((s) => s.documentId))
    return documents.filter((d) => ids.has(d.id))
  }, [sessions, documents])

  const term = q.trim().toLowerCase()
  // the server also looks inside what was said
  useEffect(() => {
    if (term.length < 3) return setFound(null)
    let live = true
    const t = setTimeout(() => searchEverything(term, 60).then((r) => live && setFound(r)).catch(() => {}), 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [term])

  const filtered = useMemo(() => {
    const inside = new Set([...(found?.messages.map((m) => m.session_id) ?? []), ...(found?.sessions.map((s) => s.id) ?? [])])
    return sessions.filter(
      (s) =>
        (docFilter === 'all' || s.documentId === docFilter) &&
        (!day || dayKey(s.updatedAt) === day) &&
        (!term || s.title.toLowerCase().includes(term) || s.documentName.toLowerCase().includes(term) || inside.has(s.id)),
    )
  }, [sessions, term, docFilter, day, found])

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

  const current = filtered.find((s) => s.id === at) ?? filtered[0]
  const said = (id: string) => found?.messages.find((m) => m.session_id === id)?.preview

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

  // up and down the list, Enter to open
  const onKeys = (e: React.KeyboardEvent) => {
    if (!filtered.length) return
    const i = filtered.findIndex((s) => s.id === current?.id)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = filtered[Math.max(0, Math.min(filtered.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]
      setAt(next.id)
      document.getElementById(`log-${next.id}`)?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && current) router.push(hrefOf(current))
  }

  return (
    <Page>
      <header>
        <h1 className="sr-only">History</h1>
        <label className="big-search">
          <span className="sr-only">Search your conversations</span>
          <input
            ref={search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => (e.key === 'Escape' ? setQ('') : onKeys(e))}
            placeholder=" "
            spellCheck={false}
            className="font-display h-[1.5em] text-[clamp(2.1rem,1rem+3.9vw,4.4rem)]"
          />
          <span className="ghost font-display text-[clamp(2.1rem,1rem+3.9vw,4.4rem)]" aria-hidden="true">
            <Rise text="Find what you *asked*" />
          </span>
          {q && (
            <button onClick={() => { setQ(''); search.current?.focus() }} className={cn(btn.icon, 'absolute right-0 top-1/2 -translate-y-1/2 rounded-full')} aria-label="Clear the search">
              <X />
            </button>
          )}
        </label>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-10 gap-y-5">
          <Days sessions={sessions} day={day} onDay={setDay} />
          {docsWithChats.length > 1 && (
            <Choice
              look="pill"
              align="end"
              label="Filter by document"
              value={docFilter}
              onChange={setDocFilter}
              options={[{ value: 'all', label: 'About any document' }, ...docsWithChats.map((d) => ({ value: d.id, label: d.filename }))]}
            />
          )}
        </div>
      </header>

      {loading ? (
        <div className="mt-14 space-y-3" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-14 max-w-2xl animate-pulse rounded-lg border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 100}ms` }} />
          ))}
        </div>
      ) : sessions.length === 0 ? (
        <div className="mt-16 max-w-lg">
          <p className="text-[17px] leading-relaxed">Nothing asked yet. Every question you put to your documents is kept here, with the answer and the passages it came from.</p>
          <Link href="/chat?new" className={cn(btn.accent, 'mt-6 !h-12 !px-6 text-[15px]')}>
            Ask the first one
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <p className="mt-14 text-[17px] text-muted-foreground">
          Nothing like that.{' '}
          <button onClick={() => { setQ(''); setDay(null); setDocFilter('all') }} className="text-foreground underline underline-offset-4">
            Show everything
          </button>
        </p>
      ) : (
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="space-y-12">
            {groups.map(([bucket, items]) => (
              <section key={bucket} aria-label={bucket}>
                <h2 className="sticky top-0 z-10 bg-linear-to-b from-background from-70% to-transparent pb-4 pt-3 font-display text-[clamp(1.3rem,1rem+0.8vw,1.7rem)]">{bucket}</h2>
                <ul>
                  {items.map((s, i) => {
                    const on = s.id === current?.id
                    return (
                      <li key={s.id} id={`log-${s.id}`} className="stagger-in log-row group" data-on={on || undefined} style={{ ['--i' as string]: i }} onMouseEnter={() => setAt(s.id)} onFocus={() => setAt(s.id)}>
                        <Link href={hrefOf(s)} className="flex min-w-0 flex-1 items-baseline gap-5 py-3.5">
                          <span className="min-w-0 flex-1">
                            <span className="log-title block text-[17px] leading-snug">{s.title}</span>
                            <span className="mt-1 block truncate text-[13px] text-muted-foreground">
                              {said(s.id) && !s.title.toLowerCase().includes(term) ? <Marked text={said(s.id)!} q={q} /> : `${s.documentName}, ${plural(Math.ceil(s.messageCount / 2), 'question')}`}
                            </span>
                          </span>
                          <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground" title={s.updatedAt.toLocaleString()}>
                            {bucket === 'Today' || bucket === 'Yesterday' ? formatTime(s.updatedAt) : timeAgo(s.updatedAt)}
                          </span>
                        </Link>
                        <button
                          onClick={() => remove(s)}
                          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                          aria-label={`Delete ${s.title}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
          {current && <Preview key={keyOf(current)} s={current} />}
        </div>
      )}
    </Page>
  )
}

/** The last four weeks, a day to a mark, stronger where more was asked. Press one to see only that day. */
function Days({ sessions, day, onDay }: { sessions: SessionItem[]; day: string | null; onDay: (d: string | null) => void }) {
  const n = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of sessions) m.set(dayKey(s.updatedAt), (m.get(dayKey(s.updatedAt)) ?? 0) + Math.max(1, Math.ceil(s.messageCount / 2)))
    return m
  }, [sessions])
  const days = useMemo(() => {
    const end = new Date()
    end.setHours(12, 0, 0, 0)
    return Array.from({ length: 28 }, (_, i) => new Date(end.getTime() - (27 - i) * DAY))
  }, [])
  const total = sessions.reduce((t, s) => t + Math.ceil(s.messageCount / 2), 0)
  if (!sessions.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className="days" role="group" aria-label="Questions by day, over four weeks">
        {days.map((d) => {
          const k = dayKey(d)
          const c = n.get(k) ?? 0
          return (
            <button
              key={k}
              disabled={!c}
              onClick={() => onDay(day === k ? null : k)}
              data-on={day === k || undefined}
              className="log-day"
              style={{ ['--v' as string]: c ? Math.min(1, 0.35 + c / 10) : 0 }}
              title={`${formatDay(d)}: ${c ? plural(c, 'question') : 'nothing'}`}
              aria-label={`${formatDay(d)}, ${plural(c, 'question')}`}
            />
          )
        })}
      </div>
      <p className="text-[14px] text-muted-foreground">
        {plural(total, 'question')} in {plural(sessions.length, 'conversation')}
        {day && (
          <>
            {' '}
            <button onClick={() => onDay(null)} className="text-foreground underline underline-offset-4">
              Show every day
            </button>
          </>
        )}
      </p>
    </div>
  )
}

const cache = new Map<string, Row[]>()
const keyOf = (s: SessionItem) => `${s.id}:${s.messageCount}` // asked again since: read again

/** The start of a conversation, on paper. */
function Preview({ s }: { s: SessionItem }) {
  const [rows, setRows] = useState<Row[] | null>(cache.get(keyOf(s)) ?? null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (cache.has(keyOf(s)) || failed) return
    let live = true
    const t = setTimeout(() => {
      getChatSession(s.id)
        .then((r) => {
          const out = (r ?? []).map((m) => ({ role: m.role, content: m.content }) as Row)
          if (r) cache.set(keyOf(s), out)
          if (live) setRows(out)
        })
        .catch(() => live && setFailed(true))
    }, 160)
    return () => {
      live = false
      clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyOf(s), failed])

  const question = rows?.find((r) => r.role === 'user')?.content ?? s.title
  const answer = rows?.find((r) => r.role === 'assistant')?.content
  const more = rows ? rows.filter((r) => r.role === 'user').slice(1, 4) : []

  return (
    <aside className="hidden lg:block" aria-label="Preview">
      <div className="sheet log-sheet sticky top-6">
        <p className="text-[13px] text-muted-foreground">
          {s.documentName}, {formatDay(s.updatedAt)}
        </p>
        <h3 className="mt-3 line-clamp-4 font-display text-[clamp(1.4rem,1rem+1.1vw,1.95rem)] [overflow-wrap:anywhere]">{question}</h3>
        <div className={cn('log-answer mt-5', (answer?.length ?? 0) > 520 && 'log-long')}>
          {answer ? (
            <Markdown content={answer.slice(0, 1400)} />
          ) : rows ? (
            <p className="text-muted-foreground">No answer was kept.</p>
          ) : failed ? (
            <p className="text-muted-foreground">
              This didn’t load.{' '}
              <button onClick={() => setFailed(false)} className="text-foreground underline underline-offset-4">
                Try again
              </button>
            </p>
          ) : (
            <div className="space-y-3" aria-busy="true">
              {[100, 94, 97, 60].map((w, i) => (
                <span key={i} className="block h-2.5 animate-pulse rounded-full bg-foreground/10" style={{ width: `${w}%`, animationDelay: `${i * 90}ms` }} />
              ))}
            </div>
          )}
        </div>
        {more.length > 0 && (
          <div className="mt-5 border-t border-border pt-4 text-[14px]">
            <p className="text-[13px] text-muted-foreground">Then you asked</p>
            <ul className="mt-1.5 space-y-1.5">
              {more.map((m, i) => (
                <li key={i} className="truncate">
                  {m.content}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex items-center gap-2">
          <Link href={hrefOf(s)} className={cn(btn.accent, '!h-11 !px-5')}>
            Carry on <ArrowRight />
          </Link>
          <button
            onClick={async () => {
              setBusy(true)
              try {
                await downloadMarkdown(s.id)
              } catch {
                toast.error('Could not save it')
              } finally {
                setBusy(false)
              }
            }}
            className={cn(btn.ghost, '!h-11 rounded-full')}
          >
            {busy ? <Loader2 className="animate-spin" /> : <Download />} Save a copy
          </button>
        </div>
      </div>
    </aside>
  )
}
