'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getBenchmark, type Benchmark } from '@/lib/benchmark'
import { usePrefersReducedMotion, useReveal } from '@/lib/motion'
import { Rise } from '@/components/shared/rise'

/** A number that counts up when it comes into view. */
function Count({ to, suffix = '' }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const put = (v: number) => (el.textContent = `${Math.round(v)}${suffix}`)
    put(to)
    if (reduced) return
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / 1400)
        put(to * (1 - Math.pow(1 - t, 4)))
        if (t < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [to, suffix, reduced])
  return <span ref={ref} className="tabular-nums">{`${to}${suffix}`}</span>
}

const pct = (v: number) => Math.round(v * 100)

/** Measured results, straight from the benchmark the server publishes. Nothing is shown until it has loaded. */
export function Proof() {
  const [b, setB] = useState<Benchmark | null>(null)
  const ref = useReveal<HTMLElement>()
  useEffect(() => {
    getBenchmark().then(setB).catch(() => {})
  }, [])
  const c = b?.configs[b.production_config]
  const a = b?.answers?.summary
  if (!b || !c) return null

  const cards: { v: number; suffix?: string; t: string; d: string; was?: number }[] = [
    { v: pct(c['hit@5']), suffix: '%', t: 'found the right passage', d: `The line that answers the question was in the first five, for ${b.n_questions} questions.` },
    ...(a?.citation_accuracy != null ? [{ v: pct(a.citation_accuracy), suffix: '%', t: 'of citations were right', d: 'The passage an answer points to really says what the answer says.' }] : []),
    ...(a?.groundedness != null ? [{ v: pct(a.groundedness), suffix: '%', t: 'of claims were in the file', d: 'Everything else is what the fact checker is there to catch.' }] : []),
    ...(a?.abstention_rate != null ? [{ v: Math.round(a.abstention_rate * a.n_unanswerable), suffix: ` of ${a.n_unanswerable}`, t: 'trick questions refused', d: 'Asked something the files don’t say, it said so.' }] : []),
  ]

  return (
    <section ref={ref} aria-labelledby="proof" className="reveal mx-auto w-full max-w-[86rem] px-5 py-28 sm:px-10">
      <header className="mb-14 flex flex-wrap items-end justify-between gap-6">
        <h2 id="proof" className="font-display text-[clamp(2.2rem,1.2rem+3.6vw,4.2rem)]">
          <Rise text={'Don’t take our\n*word* for it'} />
        </h2>
        <p className="max-w-sm text-[15px] leading-relaxed text-muted-foreground">
          {b.n_questions + b.n_unanswerable} questions over public documents, scored and published, misses included.{' '}
          <Link href="/benchmarks" className="group inline-flex items-center gap-1 font-medium text-foreground hover:text-brand">
            See every one <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </p>
      </header>
      <div className="flex snap-x gap-4 overflow-x-auto pb-12 scrollbar-none lg:grid lg:grid-cols-4 lg:overflow-visible">
        {cards.map((k, i) => (
          <article key={k.t} className={cn('proof-card flex min-h-[19rem] w-[17rem] shrink-0 snap-start flex-col rounded-[22px] p-6 lg:w-auto', i === 0 ? 'bg-brand text-brand-foreground' : 'border border-border bg-card')} style={{ ['--drop' as string]: `${[0, 36, 12, 52][i % 4]}px` }}>
            <p className="font-display text-[clamp(3rem,1.6rem+3vw,4.6rem)] !tracking-[-0.05em]"><Count to={k.v} suffix={k.suffix} /></p>
            <p className="mt-1 text-[17px] font-medium">{k.t}</p>
            <p className={cn('mt-auto pt-8 text-[14px] leading-relaxed', i === 0 ? 'opacity-85' : 'text-muted-foreground')}>{k.d}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
