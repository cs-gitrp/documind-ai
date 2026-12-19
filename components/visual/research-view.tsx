'use client'

/**
 * Deep research, shown live: the plan appears first, each sub-question lights up as it's searched (with what it
 * found in the documents, on the web and in connected apps), then the report: key findings, a section per
 * sub-question, where sources disagree, and the numbered sources. Every sentence carries its citations; hovering
 * one shows the source.
 */

import { AlertTriangle, Check, Copy, ExternalLink, FileText, Globe, Loader2, Plug, Sparkles, Telescope } from 'lucide-react'
import { toast } from 'sonner'
import type { ResearchVisual } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useOpenSource } from '@/components/chat/source-viewer'

type Src = ResearchVisual['sources'][number]

const STATUS_LINE: Record<ResearchVisual['status'], string> = {
  planning: 'Planning the questions',
  researching: 'Researching',
  writing: 'Writing the report, checking every sentence against its source',
  done: 'Report ready',
  failed: 'Nothing to report',
}

function OriginIcon({ o, className }: { o: Src['origin']; className?: string }) {
  const Icon = o === 'doc' ? FileText : o === 'web' ? Globe : Plug
  return <Icon className={cn('size-3.5 shrink-0', className)} />
}

/** Opens a document source at its passage, where that document can be opened (not in a shared link). */
function useOpenDoc() {
  const viewer = useOpenSource()
  return (s?: Src) =>
    s?.origin === 'doc' && s.doc_id && viewer?.canOpen(s.doc_id)
      ? () => viewer.open({ docId: s.doc_id, page: s.page ?? 1, ...(s.chunk_id != null ? { chunkId: s.chunk_id } : { text: s.text }) })
      : null
}

function Cite({ n, src }: { n: number; src?: Src }) {
  const open = useOpenDoc()(src)
  return (
    <span className="group/rc relative inline-block align-baseline">
      <a
        href={`#rs-${n}`}
        onClick={(e) => {
          if (!open) return // a web page or an app: jump to it in the list
          e.preventDefault()
          open()
        }}
        className="mx-[1px] inline-flex h-[17px] min-w-[17px] -translate-y-[1px] items-center justify-center rounded-[4px] bg-highlight px-[3px] font-mono text-[10.5px] font-semibold text-foreground no-underline hover:bg-ink hover:text-ink-foreground"
      >
        {n}
      </a>
      {src && (
        <span className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-[min(20rem,80vw)] -translate-x-1/2 rounded-lg border border-border bg-popover p-3 text-left text-xs leading-relaxed text-popover-foreground shadow-float group-hover/rc:block">
          <span className="label-mono mb-1 flex items-center gap-1 !text-foreground">
            <OriginIcon o={src.origin} /> {src.title}
            {src.origin === 'doc' && src.page ? ` · p.${src.page}` : ''}
          </span>
          <span className="line-clamp-4 border-l-2 border-evidence pl-2 text-muted-foreground">{src.text}</span>
        </span>
      )}
    </span>
  )
}

function Sentence({ text, cites, partial, sources }: { text: string; cites: number[]; partial?: boolean; sources: Src[] }) {
  return (
    <>
      <span className={cn(partial && 'underline decoration-dotted decoration-muted-foreground underline-offset-4')}>{text}</span>
      {cites.map((n) => (
        // by number, not position: sources nothing cites are left out of the list
        <Cite key={n} n={n} src={sources.find((s) => s.n === n)} />
      ))}
    </>
  )
}

export function ResearchView({ v }: { v: ResearchVisual }) {
  const openDoc = useOpenDoc()
  const live = v.status !== 'done' && v.status !== 'failed'
  const counts = { doc: 0, web: 0, app: 0 }
  v.sources.forEach((s) => counts[s.origin]++)
  const copy = async () => {
    const marks = (cs: number[]) => cs.map((c) => `[${c}]`).join('')
    const md = [
      `# ${v.title}`,
      '',
      ...(v.summary.length ? ['**Key findings**', '', ...v.summary.map((p) => `- ${p.text} ${marks(p.cites)}`), ''] : []),
      ...v.sections.flatMap((s) => (s.findings.length ? [`## ${s.heading}`, '', ...s.findings.map((f) => `${f.text} ${marks(f.cites)}`), ''] : [])),
      ...(v.conflicts.length ? ['## Where sources disagree', '', ...v.conflicts.map((c) => `- ${c.text} ${marks(c.cites)}`), ''] : []),
      '## Sources',
      '',
      ...v.sources.map((s) => `${s.n}. ${s.origin === 'doc' ? `${s.title}, page ${s.page}` : `${s.title} (${s.url ?? s.origin})`}`),
    ].join('\n')
    await navigator.clipboard.writeText(md)
    toast.success('Report copied as Markdown')
  }

  return (
    <figure className="my-1 overflow-hidden rounded-xl border border-border bg-card">
      <figcaption className="relative overflow-hidden border-b border-border px-4 py-3.5">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_140%_at_0%_0%,color-mix(in_oklab,var(--brand)_10%,transparent),transparent_60%)]" />
        <div className="relative flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
            <Telescope className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="label-mono">Deep research</p>
            <p className="mt-0.5 font-display text-lg leading-snug">{v.title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              {live ? <Loader2 className="size-3 animate-spin" /> : v.status === 'done' ? <Check className="size-3.5 text-success" /> : null}
              {STATUS_LINE[v.status]}
              {v.sources.length > 0 && (
                <span className="ml-1">
                  · {v.sources.length} sources: {counts.doc} from your documents{counts.web ? `, ${counts.web} web` : ''}
                  {counts.app ? `, ${counts.app} from apps` : ''}
                </span>
              )}
            </p>
          </div>
        </div>
      </figcaption>

      {/* the plan, live */}
      {(live || v.status === 'failed') && v.steps.length > 0 && (
        <ol className="!my-0 space-y-2 !pl-0 px-4 py-3.5">
          {v.steps.map((s, i) => (
            <li key={i} className="!my-0 flex list-none items-start gap-2.5 !pl-0 text-[13.5px] before:hidden animate-in fade-in-0 slide-in-from-left-1 duration-300">
              <span
                className={cn(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold',
                  s.status === 'waiting' && 'border-border text-muted-foreground',
                  s.status === 'searching' && 'border-brand text-brand',
                  (s.status === 'found' || s.status === 'done') && 'border-success bg-success/10 text-success',
                )}
              >
                {s.status === 'searching' ? <Loader2 className="size-3 animate-spin" /> : s.status === 'waiting' ? i + 1 : <Check className="size-3" />}
              </span>
              <span className="min-w-0">
                <span className={cn(s.status === 'waiting' && 'text-muted-foreground')}>{s.q}</span>
                {(s.status === 'found' || s.status === 'done') && (
                  <span className="mt-0.5 flex flex-wrap gap-x-3 text-[11.5px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><FileText className="size-3" /> {s.docs} in your documents</span>
                    {s.web > 0 && <span className="inline-flex items-center gap-1"><Globe className="size-3" /> {s.web} on the web</span>}
                    {s.apps > 0 && <span className="inline-flex items-center gap-1"><Plug className="size-3" /> {s.apps} in your apps</span>}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {v.status === 'failed' && v.reason && <p className="px-4 pb-4 text-sm text-muted-foreground">{v.reason}</p>}

      {/* the report */}
      {v.status === 'done' && (
        <div className="px-4 py-4 text-[14.5px] leading-relaxed">
          {v.summary.length > 0 && (
            <section className="rounded-lg border border-brand/25 bg-brand-soft/40 px-4 py-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-brand">
                <Sparkles className="size-3.5" /> Key findings
              </p>
              <ul className="!my-0 list-disc space-y-1.5 !pl-5 marker:text-brand">
                {v.summary.map((p, i) => (
                  <li key={i} className="!my-0">
                    <Sentence text={p.text} cites={p.cites} partial={p.support === 'partial'} sources={v.sources} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {v.sections.map((s, i) =>
            s.findings.length ? (
              <section key={i} className="mt-5">
                <h3 className="mb-1.5 text-[15px] font-semibold tracking-tight">{s.heading}</h3>
                <p className="!my-0 space-x-1">
                  {s.findings.map((f, k) => (
                    <span key={k}>
                      <Sentence text={f.text} cites={f.cites} partial={f.support === 'partial'} sources={v.sources} />{' '}
                    </span>
                  ))}
                </p>
              </section>
            ) : null,
          )}
          {v.conflicts.length > 0 && (
            <section className="mt-5 rounded-lg border border-amber-500/35 bg-amber-500/[0.07] px-4 py-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700 dark:text-amber-300">
                <AlertTriangle className="size-3.5" /> Where sources disagree
              </p>
              <ul className="!my-0 list-disc space-y-1.5 !pl-5 marker:text-brand">
                {v.conflicts.map((c, i) => (
                  <li key={i} className="!my-0">
                    <Sentence text={c.text} cites={c.cites} sources={v.sources} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="mt-6 border-t border-border pt-3">
            <p className="label-mono mb-2">Sources</p>
            <ol className="!my-0 grid gap-1.5 !pl-0 sm:grid-cols-2">
              {v.sources.map((s) => (
                <li key={s.n} id={`rs-${s.n}`} className="!my-0 flex list-none items-start gap-2 rounded-md px-2 py-1.5 !pl-2 text-[12.5px] before:hidden target:bg-highlight/40 hover:bg-muted/50">
                  <span className="mt-px font-mono text-[10.5px] font-semibold text-muted-foreground">{s.n}</span>
                  <OriginIcon o={s.origin} className="mt-0.5 text-muted-foreground" />
                  {s.origin === 'doc' ? (
                    <button
                      type="button"
                      disabled={!openDoc(s)}
                      onClick={openDoc(s) ?? undefined}
                      className="min-w-0 truncate text-left enabled:hover:underline"
                      title={openDoc(s) ? 'Open it at this passage' : s.text}
                    >
                      {s.title}
                      {s.page ? <span className="text-muted-foreground"> · p.{s.page}</span> : null}
                    </button>
                  ) : s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-1 hover:underline" title={s.text}>
                      <span className="truncate">{s.title || s.site}</span>
                      <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                    </a>
                  ) : (
                    <span className="min-w-0 truncate" title={s.text}>{s.title}</span>
                  )}
                </li>
              ))}
            </ol>
          </section>
          <div className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
            <span className="mr-2 inline-flex items-center gap-1"><Check className="size-3.5 text-success" /> Every sentence checked against its source</span>
            <button onClick={copy} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground">
              <Copy className="size-3.5" /> Markdown
            </button>
          </div>
        </div>
      )}
    </figure>
  )
}
