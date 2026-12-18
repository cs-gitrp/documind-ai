'use client'

import { useEffect } from 'react'
import { Lightbulb } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import type { ExtractionVisual, ImageVisual, PageVisual, ResearchVisual, Source, VisualAnswer } from '@/lib/types'
import { ResearchView } from '@/components/visual/research-view'
import { ExtractionView } from '@/components/visual/extraction-view'
import { VisualAnswerView } from '@/components/visual/visual-answer'
import { ImageCard, PageCard } from '@/components/visual/page-card'
import { Markdown } from '@/components/chat/markdown'
import { splitReasoning } from '@/components/chat/message'
import { matchLevel } from '@/components/chat/evidence-panel'
import { LogoMark } from '@/components/shared/brand'

export interface DocMessage {
  role: 'user' | 'assistant'
  content: string
  sources: Source[]
  /** Visuals 2: a diagram (drawn), or a generated page / picture (its card) */
  visual?: VisualAnswer | PageVisual | ImageVisual | ExtractionVisual | ResearchVisual
}

/**
 * D3: a conversation as a read-only, self-contained document: each answer with its numbered sources
 * right under it. Used by the public share page and the print/PDF export, so both read the same.
 */
export function ConversationDocument({
  title,
  filename,
  date,
  messages,
  eyebrow,
  className,
  share,
}: {
  title: string
  filename?: string
  date?: string
  messages: DocMessage[]
  eyebrow: string
  className?: string
  /** a shared conversation's id: its pages and pictures are fetched through it */
  share?: string
}) {
  // Paper is white: print in the light theme even when the app is dark, then restore it.
  useEffect(() => {
    const root = document.documentElement
    let removed = false // print events can fire twice (e.g. save-as-PDF): only undo what we did
    const before = () => {
      if (root.classList.contains('dark')) {
        removed = true
        root.classList.remove('dark')
      }
    }
    const after = () => {
      if (removed) root.classList.add('dark')
      removed = false
    }
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])
  let answerNo = 0
  return (
    <article className={cn('mx-auto w-full max-w-3xl px-5 py-10 sm:px-8 print:max-w-none print:px-0 print:py-0', className)}>
      <header className="border-b border-border pb-6">
        <p className="label-mono">{eyebrow}</p>
        <h1 className="mt-2 font-display text-[clamp(1.6rem,1.2rem+1.4vw,2.2rem)] leading-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {filename ? <>Questions about <span className="text-foreground">{filename}</span></> : 'Questions about a document'}
          {date && <> · {date}</>} · every numbered citation points to a source listed under its answer
        </p>
      </header>

      {messages.map((m, i) => {
        if (m.role === 'user') {
          return (
            <h2 key={i} className="mt-10 break-after-avoid text-lg font-semibold tracking-[-0.01em] print:mt-8">
              {m.content}
            </h2>
          )
        }
        const n = ++answerNo
        const [facts, reasoning] = splitReasoning(m.content)
        const anchor = (k: number) => `a${n}-s${k}`
        const onCite = (k: number) => document.getElementById(anchor(k))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return (
          <section key={i} className="mt-3">
            {m.visual?.kind === 'research' ? (
              <ResearchView v={m.visual} />
            ) : m.visual?.kind === 'extraction' ? (
              <div className="print:break-inside-avoid">
                <ExtractionView v={m.visual} />
              </div>
            ) : m.visual?.kind === 'page' || m.visual?.kind === 'image' ? (
              <>
                <p className="text-[15px] leading-relaxed">{m.content}</p>
                <div className="print:hidden">
                  {m.visual.kind === 'page' ? <PageCard v={m.visual} share={share} /> : <ImageCard v={m.visual} share={share} />}
                </div>
              </>
            ) : m.visual ? (
              <div className="print:break-inside-avoid">
                <VisualAnswerView visual={m.visual} sources={m.sources} onCite={onCite} />
              </div>
            ) : (
              facts && <Markdown content={facts} sources={m.sources} onCite={onCite} />
            )}
            {!m.visual && facts !== m.content && (
              <div className="mt-4 rounded-lg border border-dashed border-border px-4 py-3 print:break-inside-avoid">
                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Lightbulb className="size-3.5" /> DocuMind’s reasoning · not stated in the document
                </p>
                {reasoning && <Markdown content={reasoning} sources={m.sources} onCite={onCite} />}
              </div>
            )}
            {m.sources.length > 0 && (
              <div className="mt-4">
                <p className="label-mono">Sources</p>
                <ol className="mt-2 space-y-2">
                  {m.sources.map((s, k) => (
                    <li
                      key={k}
                      id={anchor(k + 1)}
                      className="flex gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-[13px] leading-relaxed scroll-mt-24 print:break-inside-avoid print:bg-transparent"
                    >
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[4px] bg-highlight px-1 font-mono text-[11px] font-semibold">
                        {k + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="font-medium">Page {s.page}</span>
                        <span className="ml-2 font-mono text-[10.5px] text-muted-foreground">
                          {matchLevel(s).label} · rerank {s.rerankScore.toFixed(2)}
                        </span>
                        <span className="mt-0.5 block text-muted-foreground">
                          {s.text}
                          {s.text.length >= 295 && '…'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </section>
        )
      })}

      <footer className="mt-12 flex items-center justify-between gap-4 border-t border-border pt-5 text-xs text-muted-foreground">
        <span>Answers come only from the document and cite the passages they used. Check the sources.</span>
        <Link href="/" className="inline-flex shrink-0 items-center gap-1.5 hover:text-foreground print:hidden">
          <LogoMark className="size-4" /> Made with DocuMind
        </Link>
      </footer>
    </article>
  )
}
