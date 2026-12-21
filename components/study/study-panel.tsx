'use client'

import { useState } from 'react'
import { BookOpen, Check, ChevronLeft, ChevronRight, GraduationCap, RotateCcw, ScanText, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Leafing } from '@/components/shared/leafing'
import { titleOf } from '@/components/documents/cover'
import { useArtifact } from '@/lib/use-artifact'
import type { ChunkRef, StudyData } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'

function PassageLinks({ cites }: { cites: ChunkRef[] }) {
  const viewer = useOpenSource()
  return (
    <span className="inline-flex flex-wrap gap-1">
      {cites.map((c) =>
        viewer ? (
          <button
            key={c.chunk_id}
            onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ScanText className="size-3.5" /> Page {c.page}
          </button>
        ) : (
          <span key={c.chunk_id} className="px-1.5 text-xs text-muted-foreground">
            Page {c.page}
          </span>
        ),
      )}
    </span>
  )
}

function Quiz({ data }: { data: StudyData }) {
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>(() => data.questions.map(() => null))
  const q = data.questions[i]
  const done = picked.every((p) => p !== null)
  const score = picked.filter((p, k) => p === data.questions[k].answer).length
  if (!q) return <p className="text-sm text-muted-foreground">No quiz questions could be checked against this document.</p>
  const choice = picked[i]
  const answered = choice !== null
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-mono">
          Question {i + 1} of {data.questions.length}
        </span>
        <span className="ml-auto">
          {picked.filter((p) => p !== null).length > 0 && `${score} right so far`}
        </span>
      </div>
      <p className="text-[17px] font-medium leading-snug">{q.question}</p>
      <ul className="mt-4 space-y-2">
        {q.options.map((o, k) => {
          const right = k === q.answer
          const chosen = k === choice
          return (
            <li key={k}>
              <button
                disabled={answered}
                onClick={() => setPicked((p) => p.map((x, j) => (j === i ? k : x)))}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors',
                  !answered && 'border-border hover:border-ink/40 hover:bg-surface',
                  answered && right && 'border-success/50 bg-success/10',
                  answered && chosen && !right && 'border-destructive/50 bg-destructive/10',
                  answered && !right && !chosen && 'border-border opacity-60',
                )}
              >
                <span className="mt-px font-mono text-xs text-muted-foreground">{'ABCD'[k]}</span>
                <span className="flex-1">{o}</span>
                {answered && right && <Check className="size-4 shrink-0 text-success" aria-label="correct answer" />}
                {answered && chosen && !right && <X className="size-4 shrink-0 text-destructive" aria-label="your answer" />}
              </button>
            </li>
          )
        })}
      </ul>
      {answered && (
        <div className="mt-4 rounded-lg border border-border bg-surface/60 p-3.5 text-sm animate-in fade-in-0">
          <p className="font-medium">{choice === q.answer ? 'Right.' : `Not quite: the answer is ${'ABCD'[q.answer]}.`}</p>
          <p className="mt-1 leading-relaxed text-foreground/85">{q.explanation}</p>
          <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
            From the document: <PassageLinks cites={q.cites} />
          </div>
        </div>
      )}
      <div className="mt-5 flex items-center gap-2">
        <button
          onClick={() => setI((x) => Math.max(0, x - 1))}
          disabled={i === 0}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-muted disabled:opacity-40"
        >
          <ChevronLeft className="size-4" /> Back
        </button>
        {i < data.questions.length - 1 ? (
          <button
            onClick={() => setI((x) => x + 1)}
            disabled={!answered}
            className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg bg-ink px-3 text-sm text-ink-foreground hover:bg-ink/85 disabled:opacity-40"
          >
            Next <ChevronRight className="size-4" />
          </button>
        ) : done ? (
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm font-medium">
              {score} of {data.questions.length} right
            </span>
            <button
              onClick={() => {
                setPicked(data.questions.map(() => null))
                setI(0)
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-3 text-sm hover:bg-muted"
            >
              <RotateCcw className="size-3.5" /> Try again
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

function Cards({ data }: { data: StudyData }) {
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const c = data.cards[i]
  if (!c) return <p className="text-sm text-muted-foreground">No flashcards could be checked against this document.</p>
  const go = (d: number) => {
    setFlipped(false)
    setI((x) => (x + d + data.cards.length) % data.cards.length)
  }
  return (
    <div className="mx-auto max-w-xl">
      <button
        onClick={() => setFlipped((f) => !f)}
        className="flex min-h-48 w-full flex-col items-center justify-center rounded-xl border border-border bg-card p-6 text-center shadow-soft transition-colors hover:border-ink/30"
        aria-label={flipped ? 'Show the front' : 'Show the answer'}
      >
        <span className="label-mono mb-3">{flipped ? 'Answer' : 'Term'}</span>
        <span className={cn('leading-relaxed', flipped ? 'text-[15px] text-foreground/90' : 'text-xl font-medium')}>{flipped ? c.back : c.front}</span>
        {!flipped && <span className="mt-4 text-xs text-muted-foreground">Click to reveal</span>}
      </button>
      {flipped && (
        <div className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
          From the document: <PassageLinks cites={c.cites} />
        </div>
      )}
      <div className="mt-4 flex items-center justify-center gap-3 text-sm">
        <button onClick={() => go(-1)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label="Previous card">
          <ChevronLeft className="size-4" />
        </button>
        <span className="font-mono text-xs text-muted-foreground">
          {i + 1} / {data.cards.length}
        </span>
        <button onClick={() => go(1)} className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted" aria-label="Next card">
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}

/** U3: quiz and flashcards for the open document, in a wide panel. Generated on first open, then cached. */
export function StudyPanel({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  const { state, retry } = useArtifact<StudyData>(docId, 'study', true)
  const [tab, setTab] = useState<'quiz' | 'cards'>('quiz')
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <GraduationCap className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Study <span className="text-muted-foreground">{titleOf(filename)}</span></p>
        {state.status === 'ready' && (
          <div className="ml-4 flex rounded-lg bg-surface p-0.5" role="tablist">
            {(
              [
                ['quiz', `Quiz · ${state.artifact.payload.questions.length}`, GraduationCap],
                ['cards', `Flashcards · ${state.artifact.payload.cards.length}`, BookOpen],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs', tab === id ? 'bg-card font-medium shadow-soft' : 'text-muted-foreground hover:text-foreground')}
              >
                <Icon className="size-3.5" /> {label}
              </button>
            ))}
          </div>
        )}
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close study mode">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        {state.status === 'ready' ? (
          <>
            {tab === 'quiz' ? <Quiz data={state.artifact.payload} /> : <Cards data={state.artifact.payload} />}
            <p className="mx-auto mt-8 max-w-2xl text-center text-[11px] text-muted-foreground">
              Made from {state.artifact.payload.stats.passages} passages spread over the document. Every question, answer and card was checked
              against the passage it cites
              {state.artifact.payload.stats.dropped_unsupported ? `; ${state.artifact.payload.stats.dropped_unsupported} that the text didn’t support were left out` : ''}.
            </p>
          </>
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
            <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Writing questions…' : 'Writing questions…'}</p>
            <p className="max-w-sm text-center text-xs">Each question and answer is checked against the document first. It’s saved for next time.</p>
          </div>
        )}
      </div>
    </div>
  )
}
