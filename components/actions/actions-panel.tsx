'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CalendarPlus, CircleAlert, ListChecks, Loader2, RotateCcw, ScanText, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Leafing } from '@/components/shared/leafing'
import { titleOf } from '@/components/documents/cover'
import { downloadActionsCalendar } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import type { ActionItem, ActionsData } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'
import { UnreadNote } from '@/components/shared/unread-note'
import { plural } from '@/lib/format'
import { APP_NAME, SendTaskDialog, sentFor, useWorkApps } from '@/components/connectors/send-task'
import { AppIcon } from '@/components/connectors/app-icon'

const KIND = { obligation: 'Obligation', deadline: 'Deadline', todo: 'To-do' } as const

const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Ticks are this browser's own notes about a document, kept per document. */
function useDone(docId: string) {
  const key = `documind_actions_done:${docId}`
  const [done, setDone] = useState<Set<string>>(new Set())
  useEffect(() => {
    try {
      setDone(new Set(JSON.parse(localStorage.getItem(key) || '[]')))
    } catch {
      setDone(new Set())
    }
  }, [key])
  const toggle = (id: string) =>
    setDone((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      localStorage.setItem(key, JSON.stringify([...next]))
      return next
    })
  return { done, toggle }
}

function Row({ it, done, onToggle, docId, filename }: { it: ActionItem; done: boolean; onToggle: () => void; docId: string; filename: string }) {
  const viewer = useOpenSource()
  const apps = useWorkApps()
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState<ReturnType<typeof sentFor>[string] | undefined>(undefined)
  useEffect(() => setSent(sentFor(docId)[it.id]), [docId, it.id])
  return (
    <li className="flex gap-3 rounded-lg border border-border bg-card p-3">
      <input
        type="checkbox"
        checked={done}
        onChange={onToggle}
        className="mt-1 size-4 shrink-0 accent-[var(--ink)]"
        aria-label={`Mark "${it.text}" done`}
      />
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm leading-relaxed', done && 'text-muted-foreground line-through')}>
          {it.who && <span className="font-medium">{it.who}: </span>}
          {it.text}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="label-mono">{KIND[it.kind]}</span>
          {it.date ? (
            <span className="font-medium text-foreground/80">{fmtDate(it.date)}</span>
          ) : it.due ? (
            <span className="inline-flex items-center gap-1" title={it.date_status === 'relative' ? 'A relative deadline: count from the event the document names.' : 'The document gives no year, so no exact date was assumed.'}>
              <CircleAlert className="size-3.5 text-warning" /> “{it.due}”
            </span>
          ) : null}
          {it.cites.map((c) =>
            viewer ? (
              <button key={c.chunk_id} onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })} className="inline-flex items-center gap-1 hover:text-foreground">
                <ScanText className="size-3.5" /> Page {c.page}
              </button>
            ) : (
              <span key={c.chunk_id}>Page {c.page}</span>
            ),
          )}
          {sent ? (
            <a
              href={sent.url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 rounded-md bg-success/10 px-1.5 py-0.5 font-medium text-success hover:underline"
              title={`Sent to ${APP_NAME[sent.app]}`}
            >
              <AppIcon id={sent.app} size="sm" className="size-4 rounded border-0 bg-transparent shadow-none [&_svg]:size-3" />
              {sent.key ?? 'Sent'} <ArrowUpRight className="size-3" />
            </a>
          ) : apps.length > 0 ? (
            <button
              onClick={() => setSending(true)}
              className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium hover:bg-muted hover:text-foreground"
              title={`Send to ${apps.map((a) => APP_NAME[a]).join(' or ')}`}
            >
              <Send className="size-3.5" /> Send
            </button>
          ) : null}
        </div>
      </div>
      {apps.length > 0 && (
        <SendTaskDialog item={it} docId={docId} filename={filename} apps={apps} open={sending} onOpenChange={setSending} onSent={() => setSent(sentFor(docId)[it.id])} />
      )}
    </li>
  )
}

/** D1: the document's obligations, deadlines and to-dos as a checklist; dated ones go to a calendar. */
export function ActionsPanel({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  const { state, retry } = useArtifact<ActionsData>(docId, 'actions', true)
  const { done, toggle } = useDone(docId)
  const [saving, setSaving] = useState(false)
  const groups = useMemo(() => {
    if (state.status !== 'ready') return null
    const items = state.artifact.payload.items
    return [
      { title: 'Dated', items: items.filter((i) => i.date) },
      { title: 'Relative or without a year', note: 'Dates are never guessed: count these from the event the document names.', items: items.filter((i) => !i.date && i.due) },
      { title: 'No date', items: items.filter((i) => !i.due) },
    ].filter((g) => g.items.length)
  }, [state])
  const dated = state.status === 'ready' ? state.artifact.payload.items.filter((i) => i.date).length : 0

  const unread = state.status === 'ready' ? state.artifact.payload.stats.windows_unverified ?? 0 : 0
  const suspicious = state.status === 'ready' ? state.artifact.payload.stats.dropped_suspicious ?? 0 : 0

  const calendar = async () => {
    setSaving(true)
    try {
      await downloadActionsCalendar(docId)
      toast.success(`${dated} dated item${dated === 1 ? '' : 's'} saved as a calendar file`, {
        description: 'Open it, or import it in Google Calendar, Outlook or Apple Calendar.',
      })
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <ListChecks className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Actions in <span className="text-muted-foreground">{titleOf(filename)}</span></p>
        {state.status === 'ready' && dated > 0 && (
          <button
            onClick={calendar}
            disabled={saving}
            className="ml-auto inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted disabled:opacity-50"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : <CalendarPlus className="size-3.5" />} <span><span className="max-sm:hidden">Add to calendar (.ics)</span><span className="sm:hidden">Calendar</span></span>
          </button>
        )}
        <button onClick={onClose} className={cn('rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground', !(state.status === 'ready' && dated > 0) && 'ml-auto')} aria-label="Close actions">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        {suspicious > 0 && (
          <p className="mx-auto mb-5 flex max-w-2xl items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-[13px] leading-relaxed">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            {suspicious === 1 ? 'One item was' : `${suspicious} items were`} left out because {suspicious === 1 ? 'it looks' : 'they look'} like a scam: this
            document asks for a login or payment through a link. Be careful with links in it.
          </p>
        )}
        {state.status === 'ready' && unread > 0 && (
          <UnreadNote docId={docId} kind="actions" missed={unread} of={state.artifact.payload.stats.windows} onStarted={retry} className="mx-auto mb-5 max-w-2xl" />
        )}
        {state.status === 'ready' && groups ? (
          groups.length ? (
            <div className="mx-auto max-w-2xl space-y-6">
              {groups.map((g) => (
                <section key={g.title}>
                  <h3 className="label-mono mb-1">
                    {g.title} · {g.items.length}
                  </h3>
                  {g.note && <p className="mb-2 text-xs text-muted-foreground">{g.note}</p>}
                  <ul className="space-y-2">
                    {g.items.map((it) => (
                      <Row key={it.id} it={it} done={done.has(it.id)} onToggle={() => toggle(it.id)} docId={docId} filename={filename} />
                    ))}
                  </ul>
                </section>
              ))}
              <p className="text-center text-[11px] text-muted-foreground">
                Read from {plural(state.artifact.payload.stats.candidates, 'passage')} with obligation or deadline language. Every item cites its passage and was
                checked against it; due dates are quoted exactly. Ticks are saved in this browser.
              </p>
            </div>
          ) : (
            <p className="pt-16 text-center text-sm text-muted-foreground">{unread ? 'Nothing was found in the parts that could be read.' : 'No obligations, deadlines or to-dos were found in this document.'}</p>
          )
        ) : state.status === 'failed' ? (
          <div className="flex flex-col items-center gap-3 pt-16 text-center text-sm text-muted-foreground">
            <p>{state.message}</p>
            <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-foreground hover:bg-muted">
              <RotateCcw className="size-3.5" /> Try again
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 pt-16 text-sm text-muted-foreground" aria-live="polite">
            <Leafing />
            <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Finding obligations and deadlines…' : 'Finding obligations and deadlines…'}</p>
          </div>
        )}
      </div>
    </div>
  )
}
