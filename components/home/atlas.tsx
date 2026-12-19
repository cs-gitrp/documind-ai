'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Mic } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReveal } from '@/lib/motion'
import { useFeatures } from '@/lib/features'
import { FileBadge } from '@/components/shared/brand'
import { Cite, QuarterDiagram } from './story/thread'
import { Rise } from '@/components/shared/rise'

/** Everything the app does, set like the contents page of a book. `flag`: hidden when the server has it off. */
interface Entry {
  name: string
  note: string
  page: string
  href: string
  flag?: string
}
const CONTENTS: { id: string; title: string; line: string; entries: Entry[] }[] = [
  {
    id: 'read',
    title: 'Put anything *in*',
    line: 'Whatever form it’s in, it becomes something you can ask.',
    entries: [
      { name: 'PDF, Word and text', note: 'Up to 25 MB each, several at once', page: 'Library', href: '/documents' },
      { name: 'Photos and scans', note: 'The words in a picture become searchable', page: 'Library', href: '/documents', flag: 'image_docs' },
      { name: 'Web pages', note: 'Paste a link and keep the page', page: 'Library', href: '/documents', flag: 'url_import' },
      { name: 'YouTube videos', note: 'From the browser extension, by transcript', page: 'Connectors', href: '/connectors' },
      { name: 'Hindi and more', note: 'Read and answered in other languages', page: 'Library', href: '/documents', flag: 'multilingual_docs' },
      { name: 'New versions', note: 'See what changed between two drafts', page: 'Library', href: '/documents', flag: 'versions' },
    ],
  },
  {
    id: 'ask',
    title: 'Ask it your *way*',
    line: 'A quick look-up or a long investigation, by keyboard or by voice.',
    entries: [
      { name: 'Auto, Retrieve or Agent', note: 'Fast, or slow and careful; Auto picks', page: 'Ask', href: '/chat' },
      { name: 'Deep research', note: 'A plan, many searches, one cited report', page: 'Ask', href: '/chat', flag: 'research' },
      { name: 'Hands-free voice', note: 'Talk, and hear the answer read back', page: 'Ask', href: '/chat', flag: 'voice' },
      { name: 'Web look-up', note: 'Only when your files don’t cover it, and labelled', page: 'Ask', href: '/chat', flag: 'web_lookup' },
      { name: 'Reading level', note: 'The same answer, simpler or deeper', page: 'Ask', href: '/chat', flag: 'reading_level' },
      { name: 'Private mode', note: 'The model runs inside your browser', page: 'Settings', href: '/settings', flag: 'private_mode' },
    ],
  },
  {
    id: 'trust',
    title: 'Check every *word*',
    line: 'An answer is only as good as the line it came from.',
    entries: [
      { name: 'Citations on the page', note: 'Click one; the original opens, highlighted', page: 'Ask', href: '/chat' },
      { name: 'Claim checking', note: 'Each claim is compared with the passage it cites', page: 'Ask', href: '/chat' },
      { name: 'Coverage', note: 'See which parts of a question were answered', page: 'Ask', href: '/chat', flag: 'coverage' },
      { name: 'Personal data alerts', note: 'Know which files hold names and numbers', page: 'Library', href: '/documents', flag: 'privacy' },
      { name: 'Open benchmarks', note: 'Every score, with the questions behind it', page: 'Benchmarks', href: '/benchmarks' },
      { name: 'Our own models', note: 'What we trained, and where it loses', page: 'Models', href: '/models', flag: 'models_page' },
    ],
  },
  {
    id: 'make',
    title: 'Make something *new*',
    line: 'Turn an answer into a thing you can hand to someone.',
    entries: [
      { name: 'Pages and infographics', note: 'A designed page with its facts checked', page: 'Ask', href: '/chat', flag: 'pages' },
      { name: 'Diagrams and mind maps', note: 'Boxes and arrows, each one cited', page: 'Ask', href: '/chat', flag: 'visual_answers' },
      { name: 'Tables across files', note: 'One row per document, ready for Excel', page: 'Ask', href: '/chat', flag: 'extraction' },
      { name: 'Flashcards and quizzes', note: 'Study what you uploaded', page: 'Library', href: '/documents', flag: 'study' },
      { name: 'Audio overview', note: 'A spoken summary to listen to', page: 'Library', href: '/documents', flag: 'audio_overview' },
      { name: 'Concept map', note: 'The ideas in a file, and how they link', page: 'Library', href: '/documents', flag: 'concept_map' },
    ],
  },
  {
    id: 'keep',
    title: 'Keep it *together*',
    line: 'One paper is easy. This is for when there are forty.',
    entries: [
      { name: 'Collections', note: 'Ask a whole folder one question', page: 'Collections', href: '/collections', flag: 'collections' },
      { name: 'Contradictions', note: 'Find where two files disagree', page: 'Collections', href: '/collections', flag: 'consistency' },
      { name: 'Compare side by side', note: 'Two documents, one topic', page: 'Collections', href: '/collections', flag: 'compare' },
      { name: 'Notebook', note: 'Pin answers, then write a report from them', page: 'Notebook', href: '/notebook', flag: 'notebook' },
      { name: 'Team spaces', note: 'Share a collection and ask it together', page: 'Collections', href: '/collections', flag: 'team_spaces' },
      { name: 'Share a chat', note: 'A read-only link, sources included', page: 'Ask', href: '/chat', flag: 'share' },
    ],
  },
]

const strip = (t: string) => t.replace(/\*/g, '')

function Plate({ id }: { id: string }) {
  switch (id) {
    case 'read':
      return (
        <div className="relative h-64 w-64">
          {['report.pdf', 'notes.docx', 'receipt.jpg', 'draft.txt'].map((f, i) => (
            <div key={f} className="plate-sheet pop-in absolute inset-x-8 inset-y-3 rounded-lg border border-border bg-card p-5 shadow-raised" style={{ rotate: `${(i - 1.5) * 7}deg`, translate: `${(i - 1.5) * 18}px ${Math.abs(i - 1.5) * 6}px`, animationDelay: `${i * 90}ms` }}>
              <FileBadge filename={f} size="lg" />
              <div className="mt-5 space-y-2">{[90, 100, 72, 94, 60].map((w, k) => <span key={k} className="block h-1.5 rounded-full bg-border" style={{ width: `${w}%` }} />)}</div>
            </div>
          ))}
          <span className="plate-scan absolute inset-x-0 top-0 h-16" />
        </div>
      )
    case 'ask':
      return (
        <div className="w-72 space-y-4">
          <p className="pop-in ml-auto w-fit rounded-2xl rounded-br-md bg-ink px-4 py-3 text-[15px] text-ink-foreground">Which deadlines did I miss?</p>
          <div className="pop-in flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-raised" style={{ animationDelay: '160ms' }}>
            <Mic className="size-4 text-brand" />
            <span className="flex h-8 flex-1 items-center gap-[3px]">{Array.from({ length: 30 }, (_, i) => <span key={i} className="plate-wave w-[3px] rounded-full bg-brand" style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}</span>
          </div>
          <div className="pop-in flex gap-2 text-[13px]" style={{ animationDelay: '320ms' }}>
            {['Auto', 'Retrieve', 'Agent'].map((m, i) => <span key={m} className={cn('flex-1 rounded-lg border py-2 text-center', i === 2 ? 'border-brand bg-brand-soft font-medium' : 'border-border text-muted-foreground')}>{m}</span>)}
          </div>
          <p className="pop-in text-center text-xs text-muted-foreground" style={{ animationDelay: '480ms' }}>Auto chose Agent: three files to compare</p>
        </div>
      )
    case 'trust':
      return (
        <div className="relative w-72 space-y-10">
          <div className="pop-in rounded-2xl border border-border bg-card p-4 text-[15px] leading-relaxed shadow-raised">
            Revenue rose 18% to $48.2 million. <Cite n={1} />
            <p className="mt-3 flex items-center gap-1.5 text-xs text-success"><Check className="size-3.5" /> Found on the page</p>
          </div>
          <svg className="absolute left-0 top-[92px] h-16 w-full overflow-visible" viewBox="0 0 288 64" aria-hidden="true"><path d="M230 -38 C 290 10, 60 10, 60 62" pathLength={1} className="draw-line fill-none" stroke="var(--evidence)" strokeWidth="2" style={{ animationDelay: '300ms' }} /></svg>
          <div className="pop-in rounded-md border border-border bg-card p-5 text-[13px] leading-[1.8] shadow-raised" style={{ animationDelay: '260ms' }}>
            <span className="text-muted-foreground">…closed the third quarter with </span>
            <span className="ink-mark" style={{ animationDelay: '800ms' }}>revenue of 48.2 million dollars, up 18 percent</span>
            <span className="text-muted-foreground"> year over year. Growth was driven by…</span>
          </div>
        </div>
      )
    case 'make':
      return (
        <div className="relative h-72 w-72">
          <div className="pop-in absolute left-0 top-2 w-40 -rotate-6 rounded-xl border border-border bg-card p-4 shadow-raised"><p className="label-mono">Flashcard</p><p className="mt-2 text-sm font-medium leading-snug">When is SOC 2 due again?</p><p className="mt-6 text-xs text-muted-foreground">Tap to turn</p></div>
          <div className="pop-in absolute right-0 top-8 w-36 rotate-6 rounded-xl border border-border bg-card p-4 shadow-raised" style={{ animationDelay: '120ms' }}><p className="label-mono">Listen</p><span className="mt-3 flex h-9 items-center gap-[3px]">{Array.from({ length: 16 }, (_, i) => <span key={i} className="plate-wave w-[3px] rounded-full bg-brand" style={{ animationDelay: `${(i * 211) % 900}ms` }} />)}</span></div>
          <div className="pop-in absolute inset-x-4 bottom-0 rounded-xl border border-border bg-card p-4 shadow-float" style={{ animationDelay: '240ms' }}><QuarterDiagram /></div>
        </div>
      )
    default:
      return (
        <div className="w-72 space-y-3">
          {[
            ['Lease 2025.pdf', 'Notice must be given', '30 days'],
            ['Lease 2026.pdf', 'Notice must be given', '45 days'],
          ].map(([f, a, b], i) => (
            <div key={f} className="pop-in rounded-xl border border-border bg-card p-4 shadow-raised" style={{ rotate: i ? '1.5deg' : '-1.5deg', animationDelay: `${i * 160}ms` }}>
              <p className="flex items-center gap-2.5 text-xs text-muted-foreground"><FileBadge filename={f} size="sm" /> {f}</p>
              <p className="mt-2.5 text-sm">{a} <span className="ink-mark font-medium" style={{ animationDelay: `${600 + i * 250}ms` }}>{b}</span> before leaving.</p>
            </div>
          ))}
          <p className="pop-in flex items-center gap-2 pt-2 text-[13px]" style={{ animationDelay: '900ms' }}><span className="size-2 rounded-full bg-brand" /> These two don’t agree</p>
          <div className="pop-in flex items-center gap-2 pt-2" style={{ animationDelay: '1050ms' }}><span className="flex -space-x-1.5">{[['A', 'bg-[#d4552b]'], ['M', 'bg-[#257de0]'], ['R', 'bg-[#1f8f6f]']].map(([n, bg]) => <span key={n} className={cn('flex size-6 items-center justify-center rounded-full border-2 border-surface text-[10px] font-semibold text-white', bg)}>{n}</span>)}</span><span className="text-xs text-muted-foreground">Your team sees it too</span></div>
        </div>
      )
  }
}

export function Atlas() {
  const [at, setAt] = useState(0)
  const parts = useRef<(HTMLElement | null)[]>([])
  const head = useReveal<HTMLElement>()
  const flags = useFeatures()?.features

  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setAt(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: '-45% 0px -45% 0px' },
    )
    parts.current.forEach((p) => p && io.observe(p))
    return () => io.disconnect()
  }, [])

  // until the server has answered, show it all; then only what it can really do
  const shown = CONTENTS.map((c) => ({ ...c, entries: c.entries.filter((e) => !e.flag || !flags || flags[e.flag]) }))
  const total = shown.reduce((n, c) => n + c.entries.length, 0)

  return (
    <section aria-labelledby="contents" className="relative mx-auto w-full max-w-[86rem] px-5 pb-10 pt-28 sm:px-10">
      <header ref={head} className="reveal mb-16 max-w-3xl">
        <p className="label-mono">Contents</p>
        <h2 id="contents" className="mt-4 font-display text-[clamp(2.2rem,1.2rem+3.6vw,4.2rem)]">
          <Rise text={'A short book of\neverything it *does*'} />
        </h2>
        <p className="mt-5 max-w-md text-balance text-[15px] leading-relaxed text-muted-foreground">{total} things, in five chapters. Every line opens the page where it lives.</p>
      </header>

      <div className="grid gap-x-16 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div>
          {shown.map((c, i) => (
            <section key={c.id} data-i={i} ref={(el) => { parts.current[i] = el }} aria-labelledby={`c-${c.id}`} className={cn('border-t border-border py-12 transition-opacity duration-500 first:border-t-0 first:pt-0 lg:min-h-[52vh] lg:py-16', i !== at && 'lg:opacity-40')}>
              <h3 id={`c-${c.id}`} className="font-display text-[clamp(1.7rem,1.1rem+1.8vw,2.7rem)]">
                {c.title.split(/(\*[^*]+\*)/).map((t, k) => (t.startsWith('*') ? <span key={k} className="accent-word">{strip(t)}</span> : t))}
              </h3>
              <p className="mt-2.5 text-[15px] text-muted-foreground">{c.line}</p>
              <div className="mt-8 flex justify-center rounded-2xl bg-surface py-10 lg:hidden"><Plate id={c.id} /></div>
              <ul className="mt-7">
                {c.entries.map((e) => (
                  <li key={e.name}>
                    <Link href={e.href} className="toc-row group flex items-baseline gap-3 py-2.5">
                      <span className="min-w-0 shrink-0 text-[16px] font-medium transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1.5 group-hover:text-brand">{e.name}</span>
                      <span className="hidden min-w-0 truncate text-[14px] text-muted-foreground sm:block">{e.note}</span>
                      <span className="toc-dots min-w-6 flex-1" aria-hidden="true" />
                      <span className="shrink-0 text-[13px] text-muted-foreground group-hover:text-foreground">{e.page}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="hidden lg:block">
          <div className="sticky top-[calc(var(--screen)*0.5-15rem)] flex h-[30rem] items-center justify-center" aria-hidden="true">
            <div className="plate absolute inset-0 rounded-[28px]" />
            <div key={CONTENTS[at].id} className="relative">
              <Plate id={CONTENTS[at].id} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
