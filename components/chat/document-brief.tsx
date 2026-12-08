'use client'

import { useState } from 'react'
import { BookOpen, ChevronDown, ListTree, RotateCcw, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getDownloadUrl } from '@/lib/api'
import type { ArtifactState } from '@/lib/use-artifact'
import type { ChunkRef, DocBrief, DocumentItem } from '@/lib/types'
import { useOpenSource } from './source-viewer'

/** A page reference: opens the source viewer with the passage highlighted (S2), else the file at that page. */
function PageRef({ doc, refs }: { doc: DocumentItem; refs: ChunkRef[] }) {
  const viewer = useOpenSource()
  const pages = Array.from(new Set(refs.map((r) => r.page))).sort((a, b) => a - b)
  if (!pages.length) return null
  const label = `p.${pages.slice(0, 3).join(', ')}${pages.length > 3 ? '…' : ''}`
  const cls = 'ml-1 inline-flex -translate-y-px items-center rounded-[4px] bg-highlight/70 px-1 font-mono text-[10px] font-medium text-foreground/80 align-baseline'
  if (viewer) {
    return (
      <button
        type="button"
        onClick={() => viewer.open({ page: refs[0].page, chunkId: refs[0].chunk_id })}
        className={cn(cls, 'hover:bg-ink hover:text-ink-foreground')}
        title={`See it on page ${refs[0].page}`}
      >
        {label}
      </button>
    )
  }
  if (doc.fileType !== 'pdf') return <span className={cls} title={`Page ${pages[0]}`}>{label}</span>
  return (
    <a href={`${getDownloadUrl(doc, true)}#page=${pages[0]}`} target="_blank" rel="noopener noreferrer" className={cn(cls, 'hover:bg-ink hover:text-ink-foreground')} title={`Open page ${pages[0]}`}>
      {label}
    </a>
  )
}

function Section({ icon, title, children, className }: { icon?: React.ReactNode; title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('mt-8', className)}>
      <p className="label-mono flex items-center gap-1.5">
        {icon}
        {title}
      </p>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Summary({ brief, doc }: { brief: DocBrief; doc: DocumentItem }) {
  return (
    <p className="text-[15px] leading-[1.75] text-foreground/90">
      {brief.summary.map((s, i) => (
        <span key={i}>
          {s.text}
          <PageRef doc={doc} refs={s.cites} />{' '}
        </span>
      ))}
    </p>
  )
}

function KeyNumbers({ brief, doc }: { brief: DocBrief; doc: DocumentItem }) {
  if (!brief.key_numbers.length) return null
  return (
    <Section title={`Key numbers · ${brief.key_numbers.length}`}>
      {/* Columns follow the count, so the 1px-gap grid never shows an empty cell. */}
      <div
        className={cn(
          'grid gap-px overflow-hidden rounded-xl border border-border bg-border',
          brief.key_numbers.length % 3 === 0 ? 'sm:grid-cols-3' : brief.key_numbers.length % 2 === 0 ? 'sm:grid-cols-2' : brief.key_numbers.length === 1 ? '' : 'sm:grid-cols-2',
        )}
      >
        {brief.key_numbers.map((k, i, all) => (
          <div
            key={k.label + k.value}
            className={cn('bg-card px-4 py-3', all.length % 3 !== 0 && all.length % 2 === 1 && i === all.length - 1 && all.length > 1 && 'sm:col-span-2')}
          >
            <p className="text-lg font-semibold tracking-[-0.01em] tabular-nums">{k.value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {k.label}
              <PageRef doc={doc} refs={k.cites} />
            </p>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Outline({ brief, doc }: { brief: DocBrief; doc: DocumentItem }) {
  const [all, setAll] = useState(false)
  const viewer = useOpenSource()
  if (!brief.outline.length) return null
  const items = all ? brief.outline : brief.outline.slice(0, 8)
  return (
    <Section icon={<ListTree className="size-3" />} title="Outline">
      <ol className="divide-y divide-border rounded-xl border border-border">
        {items.map((o, i) => {
          const body = (
            <>
              <span className={cn('min-w-0 flex-1 truncate', o.level > 1 && 'pl-4 text-muted-foreground')}>{o.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">p.{o.page}</span>
            </>
          )
          const cls = 'flex items-center gap-3 px-3 py-2 text-sm'
          return (
            <li key={i}>
              {viewer ? (
                <button type="button" onClick={() => viewer.open({ page: o.page })} className={cn(cls, 'w-full text-left hover:bg-surface')}>
                  {body}
                </button>
              ) : doc.fileType === 'pdf' ? (
                <a href={`${getDownloadUrl(doc, true)}#page=${o.page}`} target="_blank" rel="noopener noreferrer" className={cn(cls, 'hover:bg-surface')}>
                  {body}
                </a>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          )
        })}
      </ol>
      {brief.outline.length > 8 && (
        <button onClick={() => setAll((v) => !v)} className="mt-2 text-xs text-muted-foreground hover:text-foreground">
          {all ? 'Show less' : `Show all ${brief.outline.length} sections`}
        </button>
      )}
    </Section>
  )
}

function Glossary({ brief, doc }: { brief: DocBrief; doc: DocumentItem }) {
  if (!brief.glossary.length) return null
  return (
    <details className="group mt-8 rounded-xl border border-border">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm">
        <span className="flex items-center gap-2">
          <BookOpen className="size-3.5 text-muted-foreground" /> Terms this document defines · {brief.glossary.length}
        </span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <dl className="grid gap-x-6 gap-y-3 border-t border-border px-4 py-4 sm:grid-cols-2">
        {brief.glossary.map((g) => (
          <div key={g.term}>
            <dt className="text-sm font-medium">{g.term}</dt>
            <dd className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
              {g.definition}
              <PageRef doc={doc} refs={g.cites} />
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function StarterQuestions({ questions, onAsk, onFill }: { questions: string[]; onAsk: (q: string) => void; onFill: (q: string) => void }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {questions.map((q, i) => (
        <li key={q} className="group flex items-center animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both" style={{ animationDelay: `${i * 50}ms` }}>
          <button onClick={() => onAsk(q)} className="min-w-0 flex-1 py-3 text-left text-sm transition-colors hover:text-foreground">
            {q}
          </button>
          <button
            onClick={() => onFill(q)}
            className="ml-2 shrink-0 rounded-md px-2 py-1 text-xs text-muted-foreground opacity-0 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
            title="Edit before asking"
          >
            Edit
          </button>
        </li>
      ))}
    </ul>
  )
}

/** While the brief is being written: what it's doing right now, not a blank spinner. */
export function BriefProgress({ state, onRetry }: { state: ArtifactState<DocBrief>; onRetry: () => void }) {
  if (state.status === 'failed') {
    return (
      <div className="mt-7 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
        <span>No brief right now: {state.message}</span>
        <button onClick={onRetry} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs hover:bg-accent hover:text-foreground">
          <RotateCcw className="size-3" /> Try again
        </button>
      </div>
    )
  }
  const progress = state.status === 'working' ? state.artifact.progress : null
  return (
    <div className="mt-7 rounded-xl border border-border bg-card px-4 py-4 shadow-soft" aria-live="polite">
      <div className="flex items-center gap-3 text-sm">
        <span className="relative h-3.5 w-14 overflow-hidden rounded-[3px] bg-border/60" aria-hidden="true">
          <span className="absolute inset-y-0 w-1/2 rounded-[3px] bg-highlight animate-scan" />
        </span>
        <span className="font-medium">Writing a brief of this document</span>
        {progress?.message && <span className="truncate text-muted-foreground">· {progress.message}</span>}
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-border/70">
        <div className="h-full rounded-full bg-evidence transition-[width] duration-700" style={{ width: `${Math.max(6, progress?.pct ?? 6)}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Every line will cite its page. You can ask a question meanwhile.</p>
    </div>
  )
}

/** S1: the brief shown when a document opens: summary, key numbers, starter questions, outline, glossary. */
export function BriefBody({
  brief,
  doc,
  onAsk,
  onFill,
}: {
  brief: DocBrief
  doc: DocumentItem
  onAsk: (q: string) => void
  onFill: (q: string) => void
}) {
  return (
    <div className="animate-in fade-in-0 duration-500">
      <section className="mt-7">
        <p className="label-mono flex items-center gap-1.5">
          <Sparkles className="size-3" /> Brief
        </p>
        <div className="mt-3">
          <Summary brief={brief} doc={doc} />
        </div>
      </section>
      <KeyNumbers brief={brief} doc={doc} />
      {brief.questions.length > 0 && (
        <Section title="Start with">
          <StarterQuestions questions={brief.questions} onAsk={onAsk} onFill={onFill} />
        </Section>
      )}
      <Outline brief={brief} doc={doc} />
      <Glossary brief={brief} doc={doc} />
      <p className="mt-6 text-[11px] text-muted-foreground">
        Generated from the document. Every sentence, number and definition cites its page and was checked against the text.
      </p>
    </div>
  )
}

/** The brief inside a conversation: one collapsed line that opens the summary, numbers and outline. */
export function BriefCard({ brief, doc }: { brief: DocBrief; doc: DocumentItem }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-xl border border-border bg-card shadow-soft">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm" aria-expanded={open}>
        <Sparkles className="size-3.5 text-muted-foreground" />
        <span className="font-medium">Brief</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">· {brief.summary[0]?.text}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-border px-4 pb-5 pt-1">
          <div className="mt-4">
            <Summary brief={brief} doc={doc} />
          </div>
          <KeyNumbers brief={brief} doc={doc} />
          <Outline brief={brief} doc={doc} />
          <Glossary brief={brief} doc={doc} />
        </div>
      )}
    </div>
  )
}
