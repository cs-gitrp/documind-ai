'use client'

import './notebook.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowDown, ArrowUpRight, Check, Copy, Download, FolderInput, MoreHorizontal, Printer, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { deletePin, listCollections, updatePin, writeNotebookReport } from '@/lib/api'
import { plural, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { btn } from '@/components/shared/brand'
import { MarkerRow } from '@/components/shared/marker'
import { Page, PageTitle } from '@/components/shared/page'
import { Rise } from '@/components/shared/rise'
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

  // hovering a number in the report draws a line to the clipping it came from
  const [thread, setThread] = useState<string | null>(null)
  const trace = (pinId: string | null, from?: HTMLElement) => {
    const el = pinId ? cards.current.get(pinId) : null
    if (!el || !from) return setThread(null)
    const f = from.getBoundingClientRect()
    const t = el.getBoundingClientRect()
    if (t.bottom < 80 || t.top > innerHeight || t.right > f.left) return setThread(null)
    const [x1, y1, x2, y2] = [f.left, f.top + f.height / 2, t.right - 12, Math.min(Math.max(t.top + 24, 90), innerHeight - 30)]
    setThread(`M${x1} ${y1} C ${x1 - 120} ${y1}, ${x2 + 140} ${y2}, ${x2} ${y2}`)
  }
  const tabs = [
    ['all', 'Everything', pins?.length ?? 0] as const,
    ...(byCollection.get(null) ? [['general', 'Loose', byCollection.get(null)!] as const] : []),
    ...collections.filter((c) => byCollection.get(c.id)).map((c) => [c.id, c.name, byCollection.get(c.id)!] as const),
  ]

  return (
    <Page>
      <PageTitle title={current ? `Kept from\n*${current.name.replace(/[*\n]/g, '')}*` : 'What you *kept*'}>
        Answers and passages you pinned. Choose what belongs together and have it written up, every sentence tied to a clipping.
      </PageTitle>

      {(pins?.length ?? 0) > 0 && tabs.length > 1 && (
        <MarkerRow as="nav" aria-label="Notebooks" className="-mx-3 mt-8 flex flex-wrap">
          {tabs.map(([key, label, n]) => (
            <button
              key={key}
              onClick={() => go(key)}
              data-marked={scope === key ? 'true' : undefined}
              aria-pressed={scope === key}
              className={cn('inline-flex max-w-[16rem] items-baseline gap-1.5 rounded-md px-3 py-1 text-[15px] transition-colors', scope === key ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              <span className="truncate">{label}</span>
              <span className="text-[12px] tabular-nums opacity-60">{n}</span>
            </button>
          ))}
        </MarkerRow>
      )}

      {pins === null ? (
        <div className="mt-12 grid gap-6 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-md border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 130}ms` }} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <Empty inCollection={!!current} />
      ) : (
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            {shown.length > REPORT_MAX && <p className="mb-4 text-[13px] text-muted-foreground">A report uses up to {REPORT_MAX} clippings: the newest {REPORT_MAX} that are pinned.</p>}
            <a href="#report" className={cn(btn.accent, 'mb-6 !h-11 !px-5 lg:hidden')}>
              {report ? 'See the report' : `Write up ${plural(chosen.length, 'clipping')}`} <ArrowDown />
            </a>
            <ul className="clippings" aria-label="Clippings">
              {shown.map((p, i) => (
                <li
                  key={p.id}
                  ref={(el) => {
                    if (el) cards.current.set(p.id, el)
                  }}
                  className="drop-in"
                  style={{ ['--i' as string]: i }}
                >
                  <PinCard
                    pin={p}
                    tilt={[-0.7, 0.5, -0.3, 0.8, -0.5][i % 5]}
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
          </div>

          <div id="report" className="scroll-mt-20 lg:sticky lg:top-8">
            <div className="sheet manuscript">
              {report ? (
                <ReportPanel report={report} onCite={jump} onTrace={trace} onClose={() => setReport(null)} />
              ) : (
                <Draft pins={chosen} writing={writing} onWrite={write} onPick={jump} title={current?.name} />
              )}
            </div>
          </div>
        </div>
      )}
      {thread && (
        <svg className="pointer-events-none fixed inset-0 z-40 size-full" aria-hidden="true">
          <path key={thread} d={thread} pathLength={1} className="draw-line fill-none" stroke="var(--brand)" strokeWidth="2" />
        </svg>
      )}
    </Page>
  )
}

const firstWords = (p: PinItem) => (p.kind === 'answer' && p.question ? p.question : unwrap(p.text).replace(/[#*_`>|]/g, '')).replace(/\s+/g, ' ').slice(0, 90)

/** The report before it's written: the clippings it will use, one to a line, waiting for ink. */
function Draft({ pins, writing, onWrite, onPick, title }: { pins: PinItem[]; writing: boolean; onWrite: () => void; onPick: (id: string) => void; title?: string }) {
  return (
    <div className="flex min-h-[27rem] flex-col">
      <p className="label-mono">{writing ? 'Being written' : 'Your report'}</p>
      <p className="mt-3 font-display text-[clamp(1.7rem,1.2rem+1.4vw,2.4rem)]">
        {title ?? 'Untitled'}, <span className="accent-word">from {plural(pins.length, 'clipping')}</span>
      </p>
      <ol className="mt-6 flex-1" aria-busy={writing}>
        {pins.slice(0, 9).map((p, i) => (
          <li key={p.id} className="ruled-row">
            <button onClick={() => onPick(p.id)} className="group flex w-full items-baseline gap-4 text-left">
              <span className="w-5 shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">{i + 1}</span>
              {writing ? (
                <span className="scribble" style={{ ['--i' as string]: i, width: `${[92, 78, 96, 64, 88][i % 5]}%` }} />
              ) : (
                <span className="truncate text-[15px] group-hover:text-brand">{firstWords(p)}</span>
              )}
            </button>
          </li>
        ))}
        {pins.length > 9 && <li className="ruled-row pl-9 text-[13px] text-muted-foreground">and {pins.length - 9} more</li>}
        {pins.length === 0 && <li className="ruled-row text-[15px] text-muted-foreground">Press a clipping’s pin to put it in.</li>}
      </ol>
      <div className="mt-6">
        {writing ? (
          <p className="pulse-text text-[14px]">Writing, then checking every sentence against its clipping…</p>
        ) : (
          <>
            <button onClick={onWrite} disabled={pins.length < 2} className={cn(btn.accent, '!h-12 !px-6 text-[15px]')}>
              Write the report
            </button>
            {pins.length < 2 && <p className="mt-2.5 text-[13px] text-muted-foreground">It takes at least two clippings.</p>}
          </>
        )}
      </div>
    </div>
  )
}

function Empty({ inCollection }: { inCollection: boolean }) {
  return (
    <div className="mt-14 grid items-center gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="relative h-72" aria-hidden="true">
        {[
          ['The notice is 45 days in the new lease, not 30.', -5, 0],
          ['Above 40 °C the rate falls, because the enzyme stops working well.', 4, 92],
        ].map(([t, r, y], i) => (
          <div key={i} className="sheet drop-in absolute left-[8%] w-64 rounded-[3px] p-5 pt-7 text-[15px] leading-relaxed shadow-float" style={{ rotate: `${r}deg`, top: y as number, marginLeft: i * 70, ['--i' as string]: i * 4 }}>
            <span className="pinhead absolute left-1/2 top-2" data-in="true" />
            {t}
          </div>
        ))}
      </div>
      <div className="max-w-md">
        <h2 className="font-display text-[clamp(1.6rem,1.2rem+1.2vw,2.2rem)]">Nothing pinned {inCollection ? 'here ' : ''}yet</h2>
        <p className="mt-3 text-[16px] leading-relaxed text-muted-foreground">
          Press the pin under any answer, or beside a passage. It keeps a copy, so it stays even if the chat or the document goes. Collect a few and they can be written up as a report.
        </p>
        <Link href="/chat?new" className={cn(btn.accent, 'mt-6 !h-12 !px-6 text-[15px]')}>
          Ask something
        </Link>
      </div>
    </div>
  )
}

function PinCard({
  pin,
  tilt,
  number,
  included,
  onInclude,
  collections,
  flash,
}: {
  pin: PinItem
  tilt: number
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
    <article className={cn('sheet clipping group', answer ? 'clipping-answer' : 'clipping-passage', !included && 'clipping-out', flash && 'clipping-lit')} style={{ rotate: `${tilt}deg` }}>
      <button
        onClick={() => onInclude(!included)}
        className="absolute left-1/2 top-0 z-[2] flex size-10 -translate-x-1/2 -translate-y-1/3 cursor-pointer items-center justify-center"
        aria-pressed={included}
        aria-label={included ? 'Leave out of the report' : 'Include in the report'}
        title={included ? 'In the report. Press to leave it out' : 'Left out. Press to put it in'}
      >
        <span className="pinhead" data-in={included} />
      </button>
      <div className="flex items-start gap-2">
        <p className={cn('min-w-0 flex-1 text-[13px] leading-snug text-muted-foreground', answer && 'line-clamp-1')}>
          {number != null && (
            <span className="mr-1.5 rounded-[3px] bg-highlight px-1.5 font-mono text-[11px] font-semibold tabular-nums text-foreground" title="Its number in the report">
              {number}
            </span>
          )}
          {answer ? (docs.length ? `${docs.slice(0, 2).join(', ')}${docs.length > 2 ? '…' : ''}` : 'An answer') : `${pin.docName ?? 'A document'}${pin.page ? `, page ${pin.page}` : ''}`}
        </p>
        <DropdownMenu>
          <DropdownMenuTrigger className="-mr-2 -mt-1.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground" aria-label="Pin actions">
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

      {answer && pin.question && <h3 className="mt-2 font-[family-name:var(--font-newsreader)] text-[1.32rem] italic leading-[1.2] tracking-[-0.015em]">{pin.question}</h3>}
      <div className={cn('relative mt-3 text-[14px] leading-relaxed', !open && 'max-h-40 overflow-hidden [mask-image:linear-gradient(#000_62%,transparent)]')}>
        {answer ? (
          <Markdown content={pin.text} />
        ) : (
          <p className="whitespace-pre-line [overflow-wrap:anywhere]">
            <span className="bg-highlight [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">{unwrap(pin.text)}</span>
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between text-[12px] text-muted-foreground">
        <button onClick={() => setOpen((o) => !o)} className="underline-offset-4 hover:text-foreground hover:underline">
          {open ? 'Fold it up' : 'Read it all'}
        </button>
        <span title={pin.createdAt.toLocaleString()}>{timeAgo(pin.createdAt)}</span>
      </div>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={saveNote}
        maxLength={2000}
        rows={note ? Math.min(6, Math.ceil(note.length / 38) + note.split('\n').length - 1) : 1}
        placeholder="Write in the margin…"
        aria-label="Note"
        className="margin-note"
      />
    </article>
  )
}

function ReportPanel({ report, onCite, onTrace, onClose }: { report: NotebookReport; onCite: (pinId: string) => void; onTrace: (pinId: string | null, from?: HTMLElement) => void; onClose: () => void }) {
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
    <div>
      <div className="-mr-2 -mt-1 flex items-center gap-1">
        <span className="label-mono">Report</span>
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
      <article className="-mr-3 max-h-[calc(100dvh-var(--bar)-9.5rem)] overflow-y-auto pr-3 scrollbar-thin">
        <h2 className="mt-3 font-display text-[clamp(1.7rem,1.2rem+1.4vw,2.4rem)]">
          <Rise text={report.title.replace(/\*/g, '')} />
        </h2>
        {report.sections.map((s, i) => (
          <section key={i} className="stagger-in mt-7" style={{ ['--i' as string]: i * 3 }}>
            <h3 className="text-[15px] font-semibold">{s.heading}</h3>
            <p className="mt-1.5 text-[15.5px] leading-[1.75]">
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
                      onMouseEnter={(e) => onTrace(pinOf(n) ?? null, e.currentTarget)}
                      onMouseLeave={() => onTrace(null)}
                      className={cn(
                        'mx-0.5 inline-flex h-4 min-w-4 -translate-y-1 items-center justify-center rounded px-1 align-baseline font-mono text-[9.5px] font-semibold tabular-nums transition-colors',
                        x.support === 'partial' ? 'bg-warning/15 text-warning' : 'bg-highlight text-foreground hover:bg-brand hover:text-brand-foreground',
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
    </div>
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
