'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowDown, ArrowUp, ChevronDown, Library, Paperclip } from 'lucide-react'
import { useWorkspace } from '@/lib/workspace'
import { plural, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { FileBadge, btn } from '@/components/shared/brand'
import { UploadDropzone } from '@/components/documents/upload-dropzone'
import { Film } from './film/film'
import { Rise } from '@/components/shared/rise'

const THINGS = ['contracts', 'lecture notes', 'reports', 'lab results', 'old scans', 'meeting notes', 'manuals']
const HINTS = ['What are the key findings?', 'Which risks are mentioned?', 'List every date and deadline', 'Explain it in plain words']

/** One word trading places with the next, with a bounce. */
function Swap({ words, every = 2600 }: { words: string[]; every?: number }) {
  const [i, setI] = useState(0)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    if (reduced) return
    const t = setInterval(() => !document.hidden && setI((n) => (n + 1) % words.length), every)
    return () => clearInterval(t)
  }, [words.length, every, reduced])
  return (
    <span className="swap">
      <span className="sr-only">documents</span>
      {/* every word is here, so the line is always as wide as the longest and nothing around it moves */}
      {words.map((w, n) => (
        <span key={w} aria-hidden="true" data-on={n === i || undefined} data-was={n === (i + words.length - 1) % words.length || undefined} className="swap-word accent-word">
          {w}
        </span>
      ))}
    </span>
  )
}

/** The front door: ask, or add something to ask about, beside the film of what happens next. */
export function Hero() {
  const router = useRouter()
  const { documents, sessions, loading } = useWorkspace()
  const ready = useMemo(() => documents.filter((d) => d.status === 'indexed'), [documents])
  const [docId, setDocId] = useState('')
  const [question, setQuestion] = useState('')
  const [hint, setHint] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setHint((p) => (p + 1) % HINTS.length), 3400)
    return () => clearInterval(t)
  }, [])

  const ask = (q: string) => {
    if (!q.trim()) return
    sessionStorage.removeItem('documind_session_id')
    router.push(`/chat?${docId ? `docId=${docId}&` : ''}q=${encodeURIComponent(q.trim())}&new=${Date.now()}`)
  }
  const selected = ready.find((d) => d.id === docId)
  const empty = !loading && ready.length === 0

  return (
    <section className="hero relative flex min-h-[var(--screen)] flex-col overflow-hidden">
      <div className="hero-rules pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto grid w-full max-w-[92rem] flex-1 items-center gap-x-10 gap-y-6 px-5 pb-4 pt-10 sm:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
        <div className="min-w-0">
          <h1 className="font-display text-[clamp(2.7rem,1.3rem+4.3vw,5.4rem)] !leading-[0.98]">
            <Rise text="Ask your" />
            <br />
            <span className="rise-mask !overflow-visible">
              <Swap words={THINGS} />
            </span>
            <br />
            <Rise text="anything." delay={180} />
          </h1>
          <p className="tour-fade mt-6 max-w-[30rem] text-[clamp(15px,0.9rem+0.3vw,18px)] leading-relaxed text-muted-foreground">
            DocuMind reads what you give it, answers from it, and shows you the exact line. Then it turns the answer into something you can use.
          </p>

          <div className="hero-ask mt-8 max-w-[36rem]">
            {empty ? (
              <div className="rounded-2xl border border-border bg-card/90 p-2 shadow-float">
                <UploadDropzone compact />
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ask(question)
                }}
                className="rounded-2xl border border-border bg-card shadow-float transition-[border-color,box-shadow] focus-within:border-brand/60"
              >
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={HINTS[hint]}
                  className="h-15 w-full bg-transparent px-5 text-[17px] outline-none placeholder:text-muted-foreground/60"
                  aria-label="Ask a question"
                />
                <div className="flex items-center gap-1 px-2.5 pb-2.5">
                  <label className="relative flex min-w-0 items-center">
                    <span className="sr-only">What to ask</span>
                    {selected ? (
                      <FileBadge filename={selected.filename} type={selected.fileType} size="sm" className="pointer-events-none absolute left-2 scale-[0.8]" />
                    ) : (
                      <Library className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
                    )}
                    <select
                      value={docId}
                      onChange={(e) => setDocId(e.target.value)}
                      className="h-9 max-w-[min(48vw,270px)] appearance-none truncate rounded-lg bg-transparent pl-9 pr-7 text-[13px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="">All your documents</option>
                      {ready.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.filename}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" />
                  </label>
                  <Link href="/documents?upload=1" className={cn(btn.ghost, 'h-9 px-2.5 text-[13px]')}>
                    <Paperclip className="!size-3.5" /> <span className="hidden sm:inline">Add a file</span>
                  </Link>
                  <button type="submit" disabled={!question.trim()} className={cn(btn.accent, 'ml-auto size-9 rounded-xl px-0')} aria-label="Ask">
                    <ArrowUp />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <Film className="hero-film film-glow h-[min(62dvh,620px)] min-h-[400px] w-full xl:h-[min(74dvh,720px)]" />
      </div>

      {/* where you were */}
      <div className="relative mx-auto flex w-full max-w-[92rem] items-center gap-6 px-5 pb-6 pt-2 sm:px-10">
        <p className="label-mono hidden shrink-0 lg:block">{sessions.length ? 'Pick up where you left off' : 'Try the samples'}</p>
        <div className="flex min-w-0 flex-1 gap-x-7 gap-y-2 overflow-x-auto scrollbar-none">
          {sessions.length
            ? sessions.slice(0, 4).map((s) => (
                <Link key={s.id} href={`/chat?sessionId=${s.id}&docId=${s.documentId}`} className="group min-w-0 max-w-[15rem] shrink-0 sm:shrink">
                  <span className="block truncate text-[13.5px] underline-offset-4 group-hover:underline">{s.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{timeAgo(s.updatedAt)}</span>
                </Link>
              ))
            : ready.slice(0, 4).map((d) => (
                <Link key={d.id} href={`/chat?docId=${d.id}`} className="group flex min-w-0 max-w-[17rem] shrink-0 items-center gap-2.5 sm:shrink">
                  <FileBadge filename={d.filename} type={d.fileType} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] underline-offset-4 group-hover:underline">{d.filename}</span>
                    <span className="block text-xs text-muted-foreground">{plural(d.pages, 'page')}</span>
                  </span>
                </Link>
              ))}
        </div>
        <button onClick={() => document.getElementById('tour')?.scrollIntoView({ behavior: 'smooth' })} className="label-mono hidden shrink-0 items-center gap-2 hover:!text-foreground sm:flex">
          See how it works <ArrowDown className="tour-nudge size-3.5" />
        </button>
      </div>
    </section>
  )
}
