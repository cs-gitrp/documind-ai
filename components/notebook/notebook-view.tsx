'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowUpRight, Check, Copy, Download, FileText, FolderInput, Loader2, MessageSquare, MoreHorizontal, Pin, Printer, Quote, Sparkles, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { deletePin, listCollections, updatePin, writeNotebookReport } from '@/lib/api'
import { plural, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PageHeader, Panel, btn } from '@/components/shared/brand'
import { Markdown } from '@/components/chat/markdown'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { notebookStore, usePins } from './pin-button'
import type { CollectionItem, NotebookReport, PinItem } from '@/lib/types'

const REPORT_MAX = 60

/** 2.1 notebook (PLAN-2.1 D2, D3): everything pinned, and a cited report written only from it. */
export function NotebookView() {
  const params = useSearchParams()
  const router = useRouter()
  const scope = params.get('collection') || (params.get('scope') === 'general' ? 'general' : 'all')
  const pins = usePins()
  const [collections, setCollections] = useState<CollectionItem[]>([])
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [report, setReport] = useState<NotebookReport | null>(null)
  const [writing, setWriting] = useState(false)
  const [flash, setFlash] = useState<string | null>(null)
  const cards = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    listCollections().then(setCollections).catch(() => {})
    notebookStore.load(true)
  }, [])
  useEffect(() => setReport(null), [scope])

  const shown = useMemo(
    () => (pins ?? []).filter((p) => (scope === 'all' ? true : scope === 'general' ? !p.collectionId : p.collectionId === scope)),
    [pins, scope],
  )
  const chosen = shown.filter((p) => !excluded.has(p.id)).slice(0, REPORT_MAX)
  const byCollection = useMemo(() => {
    const n = new Map<string | null, number>()
    for (const p of pins ?? []) n.set(p.collectionId, (n.get(p.collectionId) ?? 0) + 1)
    return n
  }, [pins])
  const current = collections.find((c) => c.id === scope)
  const go = (s: string) => router.replace(s === 'all' ? '/notebook' : s === 'general' ? '/notebook?scope=general' : `/notebook?collection=${s}`)

  const write = async () => {
    setWriting(true)
    try {
      setReport(await writeNotebookReport(chosen.map((p) => p.id), current ? current.name : ''))
    } catch (e) {
      toast.error('Couldn’t write the report', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setWriting(false)
    }
  }

  const jump = (pinId: string) => {
    const el = cards.current.get(pinId)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setFlash(pinId)
    setTimeout(() => setFlash(null), 1600)
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-10">
      <PageHeader
        eyebrow={current ? 'Collection notebook' : 'Workspace'}
        title={current ? <>{current.name}</> : 'Notebook'}
        description="Answers and passages you pinned, kept as copies. Pick what belongs together and turn it into a short report where every sentence cites a pin."
        actions={
          shown.length > 0 ? (
            <button onClick={write} disabled={writing || chosen.length < 2} className={cn(btn.primary, 'disabled:pointer-events-none disabled:opacity-50')}>
              {writing ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {writing ? 'Writing…' : `Write a report from ${plural(chosen.length, 'pin')}`}
            </button>
          ) : null
        }
      />

      {/* ── Scopes ── */}
      {(pins?.length ?? 0) > 0 && (
        <nav className="flex flex-wrap gap-1.5" aria-label="Notebooks">
          {[
            ['all', 'All pins', pins?.length ?? 0] as const,
            ...(byCollection.get(null) ? [['general', 'General', byCollection.get(null)!] as const] : []),
            ...collections.filter((c) => byCollection.get(c.id)).map((c) => [c.id, c.name, byCollection.get(c.id)!] as const),
          ].map(([key, label, n]) => (
            <button
              key={key}
              onClick={() => go(key)}
              aria-pressed={scope === key}
              className={cn(
                'inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors',
                scope === key ? 'border-ink bg-ink text-ink-foreground' : 'border-border text-muted-foreground hover:bg-surface hover:text-foreground',
              )}
            >
              <span className="truncate">{label}</span>
              <span className="font-mono tabular-nums opacity-70">{n}</span>
            </button>
          ))}
        </nav>
      )}

      {pins === null ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-muted/70" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <Empty inCollection={!!current} />
      ) : (
        <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-6', (report || writing) && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]')}>
          <ul className={cn("min-w-0 space-y-3", !report && !writing && "max-w-3xl")} aria-label="Pins">
            {shown.length > REPORT_MAX && (
              <li className="text-xs text-muted-foreground">A report uses up to {REPORT_MAX} pins: the newest {REPORT_MAX} that are ticked.</li>
            )}
            {shown.map((p, i) => (
              <li
                key={p.id}
                ref={(el) => {
                  if (el) cards.current.set(p.id, el)
                }}
                className="animate-in fade-in-0 fill-mode-both"
                style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}
              >
                <PinCard
                  pin={p}
                  number={report ? report.sources.find((s) => s.pin_id === p.id)?.n : undefined}
                  included={!excluded.has(p.id)}
                  onInclude={(on) =>
                    setExcluded((prev) => {
                      const next = new Set(prev)
                      if (on) next.delete(p.id)
                      else next.add(p.id)
                      return next
                    })
                  }
                  collections={collections}
                  flash={flash === p.id}
                />
              </li>
            ))}
          </ul>
          {(report || writing) && (
            <div className="lg:sticky lg:top-6 lg:self-start">
              {writing && !report ? <ReportSkeleton count={chosen.length} /> : report && <ReportPanel report={report} onCite={jump} onClose={() => setReport(null)} />}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Empty({ inCollection }: { inCollection: boolean }) {
  return (
    <Panel className="px-6 py-16 text-center">
      <span className="mx-auto flex size-11 items-center justify-center rounded-full border border-border bg-surface">
        <Pin className="size-4 text-muted-foreground" />
      </span>
      <h2 className="mt-4 font-display text-2xl">Nothing pinned {inCollection ? 'here ' : ''}yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Use the pin under any answer, or next to a passage in the evidence panel, search results or a comparison. Pins keep a copy
        of the text, so they stay even if the chat or document goes.
      </p>
      <Link href="/chat?new" className={cn(btn.secondary, 'mt-6')}>
        Ask something
      </Link>
    </Panel>
  )
}

function PinCard({
  pin,
  number,
  included,
  onInclude,
  collections,
  flash,
}: {
  pin: PinItem
  number?: number
  included: boolean
  onInclude: (on: boolean) => void
  collections: CollectionItem[]
  flash: boolean
}) {
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState(pin.note)
  useEffect(() => setNote(pin.note), [pin.note])
  const answer = pin.kind === 'answer'
  const source = answer
    ? pin.sessionId ? `/chat?sessionId=${pin.sessionId}` : null
    : pin.docId ? `/chat?docId=${pin.docId}&new` : null
  const docs = [...new Set(pin.sources.map((s) => s.doc_name).filter(Boolean))]

  const saveNote = async () => {
    if (note.trim() === pin.note) return
    try {
      const next = await updatePin(pin.id, { note: note.trim() })
      notebookStore.set((notebookStore.get() ?? []).map((p) => (p.id === pin.id ? next : p)))
    } catch {
      toast.error('Couldn’t save the note')
    }
  }
  const move = async (collectionId: string | null) => {
    try {
      const next = await updatePin(pin.id, { collectionId })
      notebookStore.set((notebookStore.get() ?? []).map((p) => (p.id === pin.id ? next : p)))
      toast.success(collectionId ? `Moved to ${collections.find((c) => c.id === collectionId)?.name}` : 'Moved to the general notebook')
    } catch (e) {
      toast.error('Couldn’t move it', { description: e instanceof Error ? e.message : undefined })
    }
  }
  const unpin = async () => {
    notebookStore.set((notebookStore.get() ?? []).filter((p) => p.id !== pin.id))
    try {
      await deletePin(pin.id)
    } catch {
      notebookStore.load(true)
      toast.error('Couldn’t unpin')
    }
  }

  return (
    <Panel className={cn('group overflow-hidden transition-[box-shadow,opacity]', !included && 'opacity-55', flash && 'ring-2 ring-evidence shadow-raised')}>
      <div className="flex items-center gap-2 px-4 pt-3 text-xs text-muted-foreground sm:px-5">
        <button
          onClick={() => onInclude(!included)}
          className={cn(
            'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors',
            included ? 'border-ink bg-ink text-ink-foreground' : 'border-border bg-card',
          )}
          aria-pressed={included}
          aria-label={included ? 'Leave out of the report' : 'Include in the report'}
          title={included ? 'In the report' : 'Left out of the report'}
        >
          {included && <Check className="size-3" strokeWidth={3} />}
        </button>
        {number != null && (
          <span className="rounded bg-ink px-1.5 py-px font-mono text-[10px] font-semibold tabular-nums text-ink-foreground" title="Cited in the report as">
            {number}
          </span>
        )}
        <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
          {answer ? <MessageSquare className="size-3" /> : <Quote className="size-3" />}
          {answer ? 'Answer' : 'Passage'}
        </span>
        <span className="min-w-0 truncate">
          {answer ? (docs.length ? `from ${docs.slice(0, 2).join(', ')}${docs.length > 2 ? '…' : ''}` : '') : `${pin.docName ?? 'Document'}${pin.page ? ` · p. ${pin.page}` : ''}`}
        </span>
        <span className="ml-auto shrink-0 tabular-nums" title={pin.createdAt.toLocaleString()}>
          {timeAgo(pin.createdAt)}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex size-7 items-center justify-center rounded-md hover:bg-muted hover:text-foreground" aria-label="Pin actions">
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            {source && (
              <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => (window.location.href = source)}>
                <ArrowUpRight className="size-4" /> {answer ? 'Open the chat' : 'Ask about this document'}
              </DropdownMenuItem>
            )}
            {(collections.length > 0 || pin.collectionId) && <DropdownMenuSeparator />}
            {pin.collectionId && (
              <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => move(null)}>
                <FolderInput className="size-4" /> Move to the general notebook
              </DropdownMenuItem>
            )}
            {collections
              .filter((c) => c.id !== pin.collectionId)
              .slice(0, 8)
              .map((c) => (
                <DropdownMenuItem key={c.id} className="cursor-pointer gap-2" onClick={() => move(c.id)}>
                  <FolderInput className="size-4" /> <span className="truncate">Move to {c.name}</span>
                </DropdownMenuItem>
              ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={unpin}>
              <Trash2 className="size-4" /> Unpin
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="px-4 pb-3 pt-2 sm:px-5">
        {answer && pin.question && <p className="mb-1.5 text-sm font-medium leading-snug">{pin.question}</p>}
        <div
          className={cn(
            'relative text-[13.5px] leading-relaxed text-foreground/85',
            !answer && 'border-l-2 border-evidence pl-3',
            !open && 'max-h-36 overflow-hidden',
          )}
        >
          {answer ? <Markdown content={pin.text} /> : <p className="whitespace-pre-line [overflow-wrap:anywhere]">{unwrap(pin.text)}</p>}
          {!open && <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-card to-transparent" />}
        </div>
        <button onClick={() => setOpen((o) => !o)} className="mt-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          {open ? 'Show less' : 'Show all'}
        </button>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
          maxLength={2000}
          rows={note ? Math.min(4, note.split('\n').length + 1) : 1}
          placeholder="Add a note: why it matters, what to check…"
          aria-label="Note"
          className="mt-2 block w-full resize-none rounded-lg border border-transparent bg-surface/70 px-3 py-2 text-[13px] leading-relaxed outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-border focus:border-ink/30 focus:bg-card"
        />
      </div>
    </Panel>
  )
}

function ReportSkeleton({ count }: { count: number }) {
  return (
    <Panel className="p-6" aria-busy="true">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Writing from {plural(count, 'pin')}, then checking every sentence against them
      </p>
      <div className="mt-5 space-y-3">
        <div className="h-7 w-2/3 animate-pulse rounded bg-muted" />
        {[100, 96, 90, 98, 60].map((w, i) => (
          <div key={i} className="h-3 animate-pulse rounded bg-muted" style={{ width: `${w}%`, animationDelay: `${i * 80}ms` }} />
        ))}
      </div>
    </Panel>
  )
}

function ReportPanel({ report, onCite, onClose }: { report: NotebookReport; onCite: (pinId: string) => void; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const pinOf = (n: number) => report.sources.find((s) => s.n === n)?.pin_id
  const slug = report.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'notebook-report'

  const copy = async () => {
    await navigator.clipboard.writeText(report.markdown)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([report.markdown], { type: 'text/markdown' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: `${slug}.md` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const print = () => {
    const w = window.open('', '_blank', 'noopener=no,width=820,height=900')
    if (!w) return toast.error('Allow pop-ups to print the report')
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    const body = report.sections
      .map((s) => `<h2>${esc(s.heading)}</h2><p>${s.sentences.map((x) => `${esc(x.text)} <sup>[${x.cites.join(', ')}]</sup>`).join(' ')}</p>`)
      .join('')
    const refs = report.sources
      .map((s) => `<li>${esc(s.kind === 'passage' ? `${s.doc_name ?? ''}${s.page ? `, p. ${s.page}` : ''}` : `Answer to “${s.question ?? 'a question'}”`)}: “${esc(s.excerpt)}”</li>`)
      .join('')
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(report.title)}</title><style>
      body{font:15px/1.6 Georgia,serif;max-width:680px;margin:48px auto;padding:0 24px;color:#1a1a1a}
      h1{font-size:28px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 6px}sup{font-size:10px;color:#666}
      ol{font-size:12px;color:#444;padding-left:20px}.meta{font-size:12px;color:#666;margin-bottom:24px}
    </style></head><body><h1>${esc(report.title)}</h1><p class="meta">Written from pinned notes; every sentence cites a pin.</p>${body}<h2>Pins cited</h2><ol>${refs}</ol></body></html>`)
    w.document.close()
    w.focus()
    w.print()
  }

  return (
    <Panel className="overflow-hidden animate-in fade-in-0 slide-in-from-bottom-2">
      <div className="flex items-center gap-1 border-b border-border px-4 py-2.5">
        <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="label-mono ml-1">Report</span>
        <span className="ml-auto flex items-center gap-0.5">
          <button onClick={copy} className={btn.iconSm} aria-label="Copy as Markdown" title="Copy as Markdown">
            {copied ? <Check /> : <Copy />}
          </button>
          <button onClick={download} className={btn.iconSm} aria-label="Download Markdown" title="Download .md">
            <Download />
          </button>
          <button onClick={print} className={btn.iconSm} aria-label="Print or save as PDF" title="Print / PDF">
            <Printer />
          </button>
          <button onClick={onClose} className={btn.iconSm} aria-label="Close the report" title="Close">
            <X />
          </button>
        </span>
      </div>
      <article className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 py-6 sm:px-8">
        <h2 className="font-display text-[clamp(1.4rem,1.1rem+1vw,1.9rem)] leading-tight">{report.title}</h2>
        {report.sections.map((s, i) => (
          <section key={i} className="mt-6">
            <h3 className="text-[15px] font-semibold">{s.heading}</h3>
            <p className="mt-1.5 text-[14.5px] leading-[1.75] text-foreground/90">
              {s.sentences.map((x, j) => (
                <span key={j}>
                  {x.text}
                  {x.cites.map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        const id = pinOf(n)
                        if (id) onCite(id)
                      }}
                      className={cn(
                        'mx-0.5 inline-flex h-4 min-w-4 -translate-y-1 items-center justify-center rounded px-1 align-baseline font-mono text-[9.5px] font-semibold tabular-nums transition-colors',
                        x.support === 'partial' ? 'bg-warning/15 text-warning' : 'bg-evidence-soft text-foreground/80 hover:bg-evidence/30',
                      )}
                      title={x.support === 'partial' ? 'Partly supported by this pin' : 'Show the pin'}
                    >
                      {n}
                    </button>
                  ))}{' '}
                </span>
              ))}
            </p>
          </section>
        ))}
        <p className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          {plural(report.stats.sentences, 'sentence')} citing {plural(report.stats.pins_cited, 'pin')} of {report.stats.pins}.
          {report.stats.dropped_uncited + report.stats.dropped_unsupported > 0 &&
            ` ${plural(report.stats.dropped_uncited + report.stats.dropped_unsupported, 'sentence')} the pins didn’t support ${report.stats.dropped_uncited + report.stats.dropped_unsupported === 1 ? 'was' : 'were'} left out.`}
          {!report.stats.verified && ' The checker was unavailable, so sentences weren’t verified against their pins this time.'}
        </p>
      </article>
    </Panel>
  )
}

/** PDF text keeps the page's line breaks and hyphenation: join wrapped lines, keep paragraph breaks. */
function unwrap(text: string) {
  return text
    .replace(/(\w)-\n(?=[a-z])/g, '$1')
    .replace(/([^\n])\n(?!\n)/g, '$1 ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}
