'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, ChevronDown, ChevronLeft, GitCompareArrows, RotateCcw } from 'lucide-react'
import { getVersions } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import { plural, stripExt } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FileBadge, Panel, btn } from '@/components/shared/brand'
import type { ChangeCategory, ChangesData, VersionChange, VersionInfo } from '@/lib/types'
import { changesHref } from './versions-dialog'

const CATEGORY: Record<ChangeCategory, string> = {
  numbers: 'Numbers',
  dates: 'Dates',
  obligations: 'Duties',
  scope: 'Scope',
  wording: 'Meaning',
  format: 'Format',
  moved: 'Moved',
}
const TYPE: Record<VersionChange['type'], { label: string; dot: string }> = {
  changed: { label: 'Changed', dot: 'bg-warning' },
  added: { label: 'Added', dot: 'bg-success' },
  removed: { label: 'Removed', dot: 'bg-destructive' },
  moved: { label: 'Moved', dot: 'bg-muted-foreground' },
}

type Filter = 'material' | 'all'

/** 2.1 version compare (PLAN-2.1 C4): what changed between two versions, the changes that matter first. */
export function ChangesView() {
  const params = useSearchParams()
  const router = useRouter()
  const docId = params.get('doc') || ''
  const [chain, setChain] = useState<VersionInfo[] | null>(null)
  const [filter, setFilter] = useState<Filter>('material')
  const [only, setOnly] = useState<ChangeCategory | null>(null)

  useEffect(() => {
    if (!docId) return
    getVersions(docId)
      .then(setChain)
      .catch(() => setChain([]))
  }, [docId])

  const me = chain?.findIndex((v) => v.id === docId) ?? -1
  const against = params.get('against') || (me > 0 ? chain![me - 1].id : '')
  const { state, retry } = useArtifact<ChangesData>(docId, 'changes', !!against, against ? { against } : undefined)
  const data = state.status === 'ready' ? state.artifact.payload : null

  const shown = useMemo(() => {
    if (!data) return []
    return data.changes.filter((c) => (only ? c.category === only : filter === 'all' || c.material !== false))
  }, [data, filter, only])
  const minor = data ? data.changes.filter((c) => c.material === false).length : 0
  const counts = useMemo(() => {
    const n = new Map<ChangeCategory, number>()
    for (const c of data?.changes ?? []) n.set(c.category, (n.get(c.category) ?? 0) + 1)
    return [...n.entries()].sort((a, b) => order(a[0]) - order(b[0]))
  }, [data])

  // A change sits under its section; consecutive changes in one section share one heading.
  const groups = useMemo(() => {
    const out: { section: string; items: VersionChange[] }[] = []
    for (const c of shown) {
      const section = (c.new ?? c.old)?.section || ''
      if (out.length && out[out.length - 1].section === section) out[out.length - 1].items.push(c)
      else out.push({ section, items: [c] })
    }
    return out
  }, [shown])

  const oldIdx = chain?.findIndex((v) => v.id === against) ?? -1

  if (!docId || (chain && me < 0)) return <Message title="Nothing to compare" body="Open a document's Versions to compare it with an earlier one." />
  if (chain && !against)
    return (
      <Message
        title="No earlier version yet"
        body="Link this document to the one it replaces (Library → the document's menu → Versions), then come back to see what changed."
      />
    )

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <Link href="/documents" className="-ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
        <ChevronLeft className="size-3.5" /> Library
      </Link>

      {/* ── Header: the two versions ── */}
      <header className="mt-4">
        <p className="label-mono">What changed</p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <VersionTag label={oldIdx >= 0 ? `v${oldIdx + 1}` : 'Before'} name={data?.old.filename ?? chain?.[oldIdx]?.filename} type={data?.old.file_type} muted />
          <ArrowRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
          <VersionTag label={me >= 0 ? `v${me + 1}` : 'After'} name={data?.new.filename ?? chain?.[me]?.filename} type={data?.new.file_type} />
        </div>
        {chain && chain.length > 2 && (
          <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Other comparisons">
            {chain.slice(1).map((v, i) => {
              const on = v.id === docId && chain[i].id === against
              return (
                <button
                  key={v.id}
                  onClick={() => router.replace(changesHref(v.id, chain[i].id))}
                  className={cn(
                    'rounded-full border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors',
                    on ? 'border-ink bg-ink text-ink-foreground' : 'border-border text-muted-foreground hover:bg-surface hover:text-foreground',
                  )}
                >
                  v{i + 1} → v{i + 2}
                </button>
              )
            })}
          </nav>
        )}
      </header>

      {state.status === 'failed' ? (
        <Panel className="mt-8 px-6 py-10 text-center">
          <p className="font-medium">Couldn’t compare these versions</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">{state.message}</p>
          <button onClick={retry} className={cn(btn.secondary, 'mt-5')}>
            <RotateCcw className="size-4" /> Try again
          </button>
        </Panel>
      ) : !data ? (
        <Working message={state.status === 'working' ? state.artifact.progress?.message : undefined} />
      ) : data.changes.length === 0 ? (
        <Panel className="mt-8 px-6 py-14 text-center">
          <GitCompareArrows className="mx-auto size-5 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 font-display text-xl">The text is the same</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">No sentence was added, removed, moved or edited between these versions.</p>
        </Panel>
      ) : (
        <>
          {/* ── Summary ── */}
          <section className="mt-8 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-[1.3fr_1fr_1fr]" aria-label="Summary">
            <Stat value={data.stats.material + data.stats.unjudged} label={data.stats.material + data.stats.unjudged === 1 ? 'change that matters' : 'changes that matter'} strong />
            <Stat value={minor} label={minor === 1 ? 'minor edit' : 'minor edits'} />
            <Stat value={data.stats.total} label="in all" detail={`${data.stats.added} added · ${data.stats.removed} removed · ${data.stats.moved} moved`} />
          </section>

          {/* ── Filters ── */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-card p-0.5 shadow-soft" role="tablist" aria-label="Show">
              {(['material', 'all'] as const).map((f) => (
                <button
                  key={f}
                  role="tab"
                  aria-selected={!only && filter === f}
                  onClick={() => {
                    setFilter(f)
                    setOnly(null)
                  }}
                  className={cn(
                    'rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    !only && filter === f ? 'bg-ink text-ink-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {f === 'material' ? 'What matters' : 'Everything'}
                </button>
              ))}
            </div>
            <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            {counts.map(([cat, n]) => (
              <button
                key={cat}
                onClick={() => setOnly(only === cat ? null : cat)}
                aria-pressed={only === cat}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
                  only === cat ? 'border-ink bg-ink text-ink-foreground' : 'border-border text-muted-foreground hover:bg-surface hover:text-foreground',
                )}
              >
                {CATEGORY[cat]} <span className="font-mono tabular-nums opacity-70">{n}</span>
              </button>
            ))}
          </div>

          {/* ── Changes ── */}
          <div className="mt-6 space-y-8">
            {groups.length === 0 && (
              <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
                Nothing that changes the meaning. {minor ? `${plural(minor, 'minor edit')} under Everything.` : ''}
              </p>
            )}
            {groups.map((g, gi) => (
              <section key={gi} className="space-y-3">
                {g.section && <h2 className="label-mono truncate">{g.section}</h2>}
                {g.items.map((c, i) => (
                  <ChangeCard key={c.id} c={c} oldLabel={oldIdx >= 0 ? `v${oldIdx + 1}` : 'Before'} newLabel={`v${me + 1}`} delay={Math.min(gi * 2 + i, 12) * 30} />
                ))}
              </section>
            ))}
            {!only && filter === 'material' && minor > 0 && (
              <button
                onClick={() => setFilter('all')}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-3 text-sm text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
              >
                <ChevronDown className="size-4" /> Show {plural(minor, 'minor edit')} too
              </button>
            )}
          </div>
          <p className="mt-10 text-xs text-muted-foreground">
            Compared sentence by sentence. Numbers, dates, duties and scope are flagged from the words themselves; a model wrote the
            one-line explanations{data.stats.reviewed < data.stats.total - minor ? ' for most changes' : ''} and judged rewording. Check the
            highlighted text before relying on a change.
          </p>
        </>
      )}
    </div>
  )
}

function order(c: ChangeCategory) {
  return ['numbers', 'dates', 'obligations', 'scope', 'wording', 'moved', 'format'].indexOf(c)
}

function VersionTag({ label, name, type, muted }: { label: string; name?: string; type?: string; muted?: boolean }) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', muted && 'opacity-70')}>
      {name ? <FileBadge filename={name} type={type} size="md" /> : <span className="h-10 w-8 animate-pulse rounded-[5px] bg-muted" />}
      <div className="min-w-0">
        <span className="font-mono text-[11px] font-semibold uppercase tabular-nums text-muted-foreground">{label}</span>
        <p className={cn('truncate font-display leading-tight', muted ? 'text-lg' : 'text-[clamp(1.35rem,1.05rem+1vw,1.8rem)]')}>
          {name ? stripExt(name) : <span className="inline-block h-6 w-48 animate-pulse rounded bg-muted align-middle" />}
        </p>
      </div>
    </div>
  )
}

function Stat({ value, label, detail, strong }: { value: number; label: string; detail?: string; strong?: boolean }) {
  return (
    <div className="bg-card px-3.5 py-3.5 sm:px-5 sm:py-4">
      <p className={cn('font-display tabular-nums leading-none', strong ? 'text-3xl text-foreground sm:text-4xl' : 'text-2xl text-foreground/80 sm:text-3xl')}>
        {value}
      </p>
      <p className="mt-1.5 text-xs leading-snug text-muted-foreground">
        {label}
        {detail && <span className="hidden sm:inline"> · {detail}</span>}
      </p>
    </div>
  )
}

function ChangeCard({ c, oldLabel, newLabel, delay }: { c: VersionChange; oldLabel: string; newLabel: string; delay: number }) {
  const t = TYPE[c.type]
  const minor = c.material === false
  return (
    <Panel
      className={cn('overflow-hidden animate-in fade-in-0 slide-in-from-bottom-1 fill-mode-both', minor && 'shadow-none')}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-3.5 text-xs text-muted-foreground sm:px-5">
        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
          <span className={cn('size-1.5 rounded-full', t.dot)} aria-hidden="true" />
          {t.label}
          {c.type === 'moved' && c.edited ? ' and edited' : ''}
        </span>
        <span className="label-mono !text-[10px]">{CATEGORY[c.category]}</span>
        {c.material === null && (
          <span className="rounded border border-warning/40 px-1.5 py-px text-[10px] text-warning" title="The model was unavailable, so this wasn't judged">
            not reviewed
          </span>
        )}
        <span className="ml-auto font-mono text-[11px] tabular-nums">
          {c.old && `${oldLabel} p.${c.old.page}`}
          {c.old && c.new && ' → '}
          {c.new && `${newLabel} p.${c.new.page}`}
        </span>
      </div>
      <p className={cn('px-4 pt-1.5 text-[15px] leading-relaxed sm:px-5', minor ? 'text-muted-foreground' : 'text-foreground')}>{c.explanation}</p>

      <div className={cn('mt-3 grid border-t border-border text-[13.5px] leading-relaxed', c.old && c.new && 'md:grid-cols-2')}>
        {c.old && (
          <Side label={oldLabel} tone="old">
            {c.diff ? c.diff.map(([op, text], i) => (op === 'ins' ? null : <Run key={i} op={op} text={text} />)) : <Run op={c.type === 'removed' ? 'del' : 'eq'} text={c.old.text} />}
          </Side>
        )}
        {c.new && (
          <Side label={newLabel} tone="new" divided={!!c.old}>
            {c.diff ? c.diff.map(([op, text], i) => (op === 'del' ? null : <Run key={i} op={op} text={text} />)) : <Run op={c.type === 'added' ? 'ins' : 'eq'} text={c.new.text} />}
          </Side>
        )}
      </div>
    </Panel>
  )
}

function Side({ label, tone, divided, children }: { label: string; tone: 'old' | 'new'; divided?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('px-4 py-3 sm:px-5', tone === 'old' ? 'bg-surface/60' : 'bg-card', divided && 'border-t border-border md:border-l md:border-t-0')}>
      <p className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-foreground/85 [overflow-wrap:anywhere]">{children}</p>
    </div>
  )
}

function Run({ op, text }: { op: 'eq' | 'del' | 'ins'; text: string }) {
  if (op === 'eq') return <>{text}</>
  return op === 'del' ? (
    <del className="rounded-[3px] bg-destructive/12 px-0.5 text-destructive decoration-destructive/50">{text}</del>
  ) : (
    <ins className="rounded-[3px] bg-success/15 px-0.5 text-foreground no-underline">{text}</ins>
  )
}

function Working({ message }: { message?: string }) {
  return (
    <div className="mt-8 space-y-4" aria-busy="true">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-ink/40" />
          <span className="relative inline-flex size-2 rounded-full bg-ink/70" />
        </span>
        {message || 'Comparing the two versions'}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl bg-muted/70" style={{ animationDelay: `${i * 120}ms` }} />
      ))}
    </div>
  )
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center px-6 py-24 text-center">
      <GitCompareArrows className="size-5 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-3 font-display text-2xl">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{body}</p>
      <Link href="/documents" className={cn(btn.secondary, 'mt-6')}>
        <ChevronLeft className="size-4" /> Library
      </Link>
    </div>
  )
}
