'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, ArrowUp, ChevronDown, CornerDownLeft, History, Library, MessageSquare, Upload } from 'lucide-react'
import { useWorkspace } from '@/lib/workspace'
import { getBenchmark, type ConfigResult } from '@/lib/benchmark'
import { plural, timeAgo } from '@/lib/format'
import { useReveal, useSpotlightGroup } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { FileBadge, Kbd, StatusPill, btn } from '@/components/shared/brand'
import { RetrievalField } from '@/components/home/retrieval-field'
import { PipelineDiagram } from '@/components/home/pipeline-diagram'
import { UploadDropzone } from '@/components/documents/upload-dropzone'

const PROMPTS = [
  'What are the key findings?',
  'Which risks are mentioned?',
  'List every date and deadline',
  'Explain the method in plain words',
]

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function HomePage() {
  const router = useRouter()
  const { documents, sessions, loading } = useWorkspace()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])
  const [docId, setDocId] = useState('')
  const [question, setQuestion] = useState('')
  const [hello, setHello] = useState('Welcome')
  const [ph, setPh] = useState(0)
  const pipelineRef = useReveal<HTMLElement>()
  const workspaceRef = useReveal<HTMLElement>()
  const qualityRef = useReveal<HTMLElement>()
  const [bench, setBench] = useState<ConfigResult | null>(null)
  const [benchN, setBenchN] = useState(0)
  useEffect(() => {
    getBenchmark()
      .then((b) => {
        setBench(b.configs[b.production_config])
        setBenchN(b.n_questions + b.n_unanswerable)
      })
      .catch(() => {})
  }, [])
  const spot = useSpotlightGroup<HTMLDivElement>()

  useEffect(() => setHello(greeting()), [])
  useEffect(() => {
    if (!docId && ready.length) setDocId(ready[0].id)
  }, [ready, docId])
  useEffect(() => {
    const t = setInterval(() => setPh((p) => (p + 1) % PROMPTS.length), 3400)
    return () => clearInterval(t)
  }, [])

  const ask = (q: string) => {
    if (!docId || !q.trim()) return
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?docId=${docId}&q=${encodeURIComponent(q.trim())}&new=${Date.now()}`)
  }

  const selected = ready.find((d) => d.id === docId)
  const lastSession = sessions[0]
  const hasDocs = ready.length > 0

  return (
    <div ref={spot} className="pb-20">
      {/* ── Hero: ask, over the retrieval field ───────────────────────── */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 [mask-image:radial-gradient(ellipse_75%_70%_at_50%_45%,black_30%,transparent_80%)]">
          <RetrievalField />
        </div>
        <div className="relative mx-auto flex min-h-[min(560px,72dvh)] w-full max-w-3xl flex-col justify-center px-5 py-16 sm:px-8">
          <p className="label-mono">{hello}</p>
          <h1 className="mt-4 font-display text-[clamp(2.25rem,1.4rem+3.6vw,4rem)]">
            Ask your documents <span className="mark-highlight">anything</span>.
          </h1>
          <p className="mt-4 max-w-xl text-[clamp(15px,0.9rem+0.25vw,17px)] leading-relaxed text-muted-foreground">
            Every answer is built from passages in your files and cites them, so you can see exactly where it came from.
          </p>

          <div className="mt-9">
            {hasDocs ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ask(question)
                }}
                className="rounded-xl border border-border bg-card shadow-float transition-[border-color,box-shadow] focus-within:border-ink/40"
              >
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={PROMPTS[ph]}
                  className="h-14 w-full bg-transparent px-4 text-base outline-none placeholder:text-muted-foreground/70 sm:px-5"
                  aria-label="Ask a question"
                />
                <div className="flex items-center gap-2 border-t border-border px-2 py-2 sm:px-3">
                  <label className="relative flex min-w-0 items-center">
                    <span className="sr-only">Document to ask</span>
                    <FileBadge filename={selected?.filename || 'doc.pdf'} type={selected?.fileType} size="sm" className="pointer-events-none absolute left-2 scale-[0.8]" />
                    <select
                      value={docId}
                      onChange={(e) => setDocId(e.target.value)}
                      className="h-8 max-w-[min(56vw,320px)] appearance-none truncate rounded-md bg-transparent pl-9 pr-7 text-[13px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {ready.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.filename}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
                  </label>
                  <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground sm:flex">
                    <Kbd>
                      <CornerDownLeft className="size-3" />
                    </Kbd>
                    to ask
                  </span>
                  <button type="submit" disabled={!question.trim()} className={cn(btn.primary, 'ml-auto size-8 px-0 sm:ml-1')} aria-label="Ask">
                    <ArrowUp />
                  </button>
                </div>
              </form>
            ) : (
              <div className="rounded-xl border border-border bg-card/90 p-2 shadow-float backdrop-blur-sm">
                <UploadDropzone compact />
              </div>
            )}

            {hasDocs && (
              <div className="mt-4 flex flex-wrap gap-2">
                {PROMPTS.slice(0, 3).map((p) => (
                  <button
                    key={p}
                    onClick={() => ask(p)}
                    className="rounded-md border border-border bg-card/80 px-2.5 py-1 text-[13px] text-muted-foreground backdrop-blur-sm transition hover:border-ink/25 hover:text-foreground"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        {/* ── Quick actions ─────────────────────────────────────────────── */}
        <nav className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border mt-8 sm:grid-cols-4 [&>*]:bg-card" aria-label="Quick actions">
          {[
            { href: '/documents?upload=1', icon: Upload, label: 'Upload', hint: 'PDF, DOCX, TXT' },
            { href: '/documents', icon: Library, label: 'Library', hint: plural(documents.length, 'document') },
            { href: lastSession ? `/chat?sessionId=${lastSession.id}&docId=${lastSession.documentId}` : '/chat', icon: MessageSquare, label: lastSession ? 'Continue' : 'New chat', hint: lastSession ? lastSession.title : 'Ask a question' },
            { href: '/history', icon: History, label: 'History', hint: plural(sessions.length, 'conversation') },
          ].map((a) => (
            <Link key={a.label} href={a.href} className="group flex min-w-0 items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface">
              <a.icon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{a.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{a.hint}</span>
              </span>
              <ArrowRight className="ml-auto size-3.5 shrink-0 -translate-x-1 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
            </Link>
          ))}
        </nav>

        {/* ── Workspace ─────────────────────────────────────────────────── */}
        <section ref={workspaceRef} className="reveal mt-14 grid gap-10 lg:grid-cols-[1.35fr_1fr]">
          <div className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-sm font-medium">Documents</h2>
              <Link href="/documents" className="text-xs text-muted-foreground hover:text-foreground">
                View all
              </Link>
            </div>
            {loading ? (
              <div className="space-y-px overflow-hidden rounded-xl border border-border">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse bg-surface" />
                ))}
              </div>
            ) : documents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                No documents yet. Upload one above to get started.
              </p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-soft">
                {documents.slice(0, 5).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={d.status === 'indexed' ? `/chat?docId=${d.id}` : '/documents'}
                      className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface"
                    >
                      <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{d.filename}</span>
                        <span className="block text-xs text-muted-foreground">
                          {plural(d.pages, 'page')} · {timeAgo(d.uploadedAt)}
                        </span>
                      </span>
                      <StatusPill status={d.status} className="hidden sm:inline-flex" />
                      <span className="w-10 text-right text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">Ask →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-sm font-medium">Recent conversations</h2>
              <Link href="/history" className="text-xs text-muted-foreground hover:text-foreground">
                View all
              </Link>
            </div>
            {sessions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Questions you ask are saved here with their sources.
              </p>
            ) : (
              <ul className="space-y-1">
                {sessions.slice(0, 6).map((s) => (
                  <li key={s.id}>
                    <Link
                      href={`/chat?sessionId=${s.id}&docId=${s.documentId}`}
                      className="group block rounded-lg px-3 py-2.5 transition-colors hover:bg-surface"
                    >
                      <span className="block truncate text-sm">{s.title}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {s.documentName} · {timeAgo(s.updatedAt)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* ── How it works ──────────────────────────────────────────────── */}
        <section ref={pipelineRef} id="how" className="reveal mt-20 scroll-mt-10">
          <div className="mb-8 grid gap-3 md:grid-cols-[1fr_1fr] md:items-end">
            <div>
              <p className="label-mono">How an answer is made</p>
              <h2 className="mt-2 font-display text-[clamp(1.6rem,1.2rem+1.4vw,2.25rem)]">Nine steps from page to proof.</h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground md:justify-self-end">
              The actual pipeline behind every answer. Point at a step to see what it does and which component runs it.
            </p>
          </div>
          <div className="spotlight rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-8">
            <PipelineDiagram />
          </div>
        </section>

        {/* ── Quality ───────────────────────────────────────────────────── */}
        <section ref={qualityRef} className="reveal mt-20">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="label-mono">Measured, not claimed</p>
              <h2 className="mt-2 font-display text-[clamp(1.4rem,1.1rem+1vw,1.9rem)]">Retrieval quality</h2>
            </div>
            <Link href="/benchmarks" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              Full study <ArrowRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-3 [&>*]:bg-card">
            {(bench
              ? [
                  { k: 'Top passage correct', v: `${Math.round(bench['hit@1'] * 100)}%`, d: 'The first retrieved passage contains the evidence (Hit@1).' },
                  { k: 'Mean reciprocal rank', v: bench['mrr@5'].toFixed(2), d: 'How high the right passage ranks; 1.0 means always first.' },
                  { k: 'Evidence in top 5', v: `${Math.round(bench['hit@5'] * 100)}%`, d: 'What the answer model gets to read (Hit@5).' },
                ]
              : [
                  { k: 'Top passage correct', v: '·', d: 'Loading benchmark…' },
                  { k: 'Mean reciprocal rank', v: '·', d: '' },
                  { k: 'Evidence in top 5', v: '·', d: '' },
                ]
            ).map((m) => (
              <div key={m.k} className="p-6 sm:p-7">
                <p className="label-mono">{m.k}</p>
                <p className="mt-3 text-4xl font-semibold tracking-[-0.03em]">{m.v}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{m.d}</p>
              </div>
            ))}
          </div>
        </section>
        <p className="mt-3 text-xs text-muted-foreground">
          {benchN ? `${benchN} questions over public NIST documents, re-checked in CI on every push.` : 'From the retrieval benchmark, re-checked in CI on every push.'}
        </p>
      </div>
    </div>
  )
}
