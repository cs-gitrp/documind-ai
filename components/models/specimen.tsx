'use client'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'

/** Steps through n things while the page is being looked at. */
function useTurn(n: number, every: number) {
  const [i, setI] = useState(0)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    if (reduced) return
    const t = setInterval(() => !document.hidden && setI((x) => (x + 1) % n), every)
    return () => clearInterval(t)
  }, [n, every, reduced])
  return i
}

const ROUTES = ['A fast answer', 'The research agent', 'A picture', 'A short brief']
const ASKED: [string, number][] = [
  ['When does the lease end?', 0],
  ['Compare both leases, and check every number', 1],
  ['Draw me the water cycle', 2],
  ['What is this document about?', 3],
]

/** M1: a message comes in, and it points at the way to answer it. */
function Intent() {
  const i = useTurn(ASKED.length, 2900)
  const [q, to] = ASKED[i]
  return (
    <div>
      <p key={i} className="specimen-in font-[family-name:var(--font-newsreader)] text-[clamp(1.5rem,1rem+1.5vw,2.1rem)] italic leading-[1.15] tracking-[-0.02em]">“{q}”</p>
      <div className="relative mt-7">
      <span className="specimen-mark" aria-hidden="true" style={{ transform: `translateY(${to * 2.4}rem)` }} />
      <ul className="space-y-1">
        {ROUTES.map((r, n) => (
          <li key={r} className={cn('relative flex h-[2.15rem] items-center px-2 text-[16px] transition-opacity duration-500', n === to ? 'font-medium' : 'opacity-70')}>
            {r}
          </li>
        ))}
      </ul>
      </div>
    </div>
  )
}

const CLAIMS: { says: string; line: [string, string, string]; ok: boolean }[] = [
  { says: 'You must give 45 days’ notice.', line: ['Either party may end this lease by giving ', '45 days of written notice', '.'], ok: true },
  { says: 'The deposit is three months’ rent.', line: ['The Tenant has paid a deposit equal to ', 'two months of rent', '.'], ok: false },
]

/** M2: a sentence from an answer, held against the line it cites. */
function Verifier() {
  const i = useTurn(CLAIMS.length, 3600)
  const c = CLAIMS[i]
  return (
    <div key={i}>
      <p className="specimen-in font-[family-name:var(--font-newsreader)] text-[clamp(1.5rem,1rem+1.5vw,2.1rem)] italic leading-[1.15] tracking-[-0.02em]">“{c.says}”</p>
      <p className="mt-7 border-l-2 border-border pl-4 text-[16px] leading-relaxed">
        {c.line[0]}
        <span className="ink-mark">{c.line[1]}</span>
        {c.line[2]}
      </p>
      <p className={cn('specimen-late mt-6 inline-flex items-center gap-2 text-[16px] font-medium', c.ok ? 'text-success' : 'text-destructive')}>
        {c.ok ? <Check className="size-5" /> : <X className="size-5" />} {c.ok ? 'The line says so' : 'The line says otherwise'}
      </p>
    </div>
  )
}

const ENTITIES: [string, string?][] = [['Priya Nair', 'person'], [' will send '], ['Harbour Street Properties', 'organisation'], [' the signed copy and '], ['$9,300', 'amount'], [' by '], ['15 December', 'date'], [', as '], ['ISO 27001', 'standard'], [' requires.']]

/** M4: the names in a sentence, found and labelled. */
function Entities() {
  let n = 0
  return (
    <p className="text-[clamp(1.2rem,1rem+0.8vw,1.55rem)] leading-[2.5] tracking-[-0.01em]">
      {ENTITIES.map(([t, kind], i) =>
        kind ? (
          <span key={i} className="specimen-entity" style={{ ['--i' as string]: n++ }}>
            {t}
            <span>{kind}</span>
          </span>
        ) : (
          <span key={i}>{t}</span>
        ),
      )}
    </p>
  )
}

const PASSAGES = [
  'The rent is due on the 5th of each month.',
  'The deposit is returned within 30 days of the end.',
  'Either party may end this lease with 45 days of written notice.',
]
/** where each passage ranks: before tuning the right one (2) comes third, after it first */
const RANKS = { before: [0, 1, 2], after: [2, 0, 1] } as const

/** M3: a question, and where the passage that answers it lands, before and after tuning. */
function Embeddings() {
  const tuned = useTurn(2, 3200) === 1
  const order = tuned ? RANKS.after : RANKS.before
  return (
    <div>
      <p className="font-[family-name:var(--font-newsreader)] text-[clamp(1.5rem,1rem+1.5vw,2.1rem)] italic leading-[1.15] tracking-[-0.02em]">“How much notice must the tenant give?”</p>
      <ol className="relative mt-7 h-[9.6rem]" aria-label={tuned ? 'After tuning: the right passage comes first' : 'Before tuning: the right passage comes third'}>
        {PASSAGES.map((t, n) => {
          const at = order.indexOf(n as 0 | 1 | 2)
          return (
            <li key={n} className="specimen-rank" data-right={n === 2 || undefined} style={{ transform: `translateY(${at * 3.2}rem)` }}>
              <span className="specimen-rank-n">{at + 1}</span>
              <span className={cn(n === 2 && 'specimen-rank-hit')}>{t}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-[13px] font-medium">
        <span className={cn('transition-opacity duration-500', tuned ? 'opacity-40' : 'opacity-100')}>Before tuning</span>
        <span className="mx-2 opacity-40">→</span>
        <span className={cn('transition-opacity duration-500', tuned ? 'opacity-100' : 'opacity-40')}>Tuned on documents like yours</span>
      </p>
    </div>
  )
}

const SHOWS: Record<string, () => React.ReactNode> = { M1: Intent, M2: Verifier, M3: Embeddings, M4: Entities }

/** A small model, doing its one job, on a sheet of paper. */
export function Specimen({ id, n, planned }: { id: string; n: number; planned: boolean }) {
  const Show = SHOWS[id]
  return planned || !Show ? (
    <div className="flex min-h-72 items-end rounded-[4px] border-[1.5px] border-dashed border-foreground/20 p-8 lg:min-h-[24rem]">
      <span className="specimen-id text-foreground/15">{planned ? 'next' : n}</span>
    </div>
  ) : (
    <div className="sheet specimen relative flex min-h-72 flex-col p-8 sm:p-10 lg:min-h-[24rem]">
      <div className="flex-1">
        <Show />
      </div>
      <p className="mt-8 flex items-end justify-between gap-4 text-[13px] text-muted-foreground">
        An example of what it does
        <span className="specimen-id text-foreground/10">{n}</span>
      </p>
    </div>
  )
}
