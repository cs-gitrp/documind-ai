'use client'

import './margin.css'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUp, Check, Plus } from 'lucide-react'
// the extension's own cord, not a copy: what hangs here is what hangs in the browser
import { Cord } from '@/extension/src/ui/cord.js'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { LogoMark } from '@/components/shared/brand'

/** A question the panel can answer, and the answer in sentences, each with the passage it came from. */
export interface Ask {
  q: string
  a: { t: string; n: number }[]
}
export interface MarginHandle {
  ask: (i: number) => void
}

type State = 'loose' | 'reading' | 'added'

/**
 * The extension's panel, beside a page. The plug hangs loose until it's dragged into the page (or the button is
 * pressed); then the page can be asked about, and a citation calls `onCite` so the page itself lights the line.
 * Its questions and answers are written for the page it sits beside, and it says so.
 */
export const Margin = forwardRef<MarginHandle, {
  host: string
  title: string
  asks: Ask[]
  onCite: (n: number | null) => void
  /** show the whole thing by itself when it comes into view, unless someone gets there first */
  play?: boolean
  heading: string
  hint: string
  className?: string
}>(function Margin({ host, title, asks, onCite, play = false, heading, hint, className }, ref) {
  const [state, setState] = useState<State>('loose')
  const [turns, setTurns] = useState<number[]>([])
  const [cited, setCited] = useState<string | null>(null)
  const [near, setNear] = useState(false)
  const reduced = usePrefersReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const talk = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cord = useRef<InstanceType<typeof Cord> | null>(null)
  const waiting = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const taken = useRef(false)

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])

  const say = useCallback((i: number) => {
    setTurns((t) => [...t.filter((x) => x !== i), i])
    setCited(null)
  }, [])

  const add = useCallback(() => {
    setState((s) => {
      if (s !== 'loose') return s
      later(() => {
        setState('added')
        if (waiting.current !== null) {
          const i = waiting.current
          waiting.current = null
          later(() => say(i), 450)
        }
      }, reduced ? 200 : 1250)
      return 'reading'
    })
  }, [later, reduced, say])

  const ask = useCallback((i: number) => {
    if (state === 'added') return say(i)
    waiting.current = i                     // the page goes in first, as it does in the browser
    add()
  }, [add, say, state])
  useImperativeHandle(ref, () => ({ ask }), [ask])

  const cite = useCallback((turn: number, n: number) => {
    setCited(`${turn}-${n}`)
    onCite(null)
    requestAnimationFrame(() => onCite(n))
  }, [onCite])

  /* the cord */
  const onPlug = useRef(add)
  useEffect(() => {
    onPlug.current = add
  }, [add])
  useEffect(() => {
    if (!canvas.current) return
    const c = new Cord(canvas.current, { onPlug: () => onPlug.current(), onNear: setNear })
    cord.current = c
    c.set('loose')
    return () => {
      c.set('none')
      cord.current = null
    }
  }, [])
  useEffect(() => {
    if (state !== 'loose') cord.current?.set('plugged')
  }, [state])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  /* the newest question is the one to read */
  useEffect(() => {
    const el = talk.current
    if (el && turns.length) el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [turns, reduced])

  /* shown by itself, until someone takes hold */
  useEffect(() => {
    const el = box.current
    if (!play || !el) return
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const go = (fn: () => void, ms: number) => later(() => !taken.current && fn(), ms)
      go(add, 1100)
      go(() => say(0), 2900)
      go(() => cite(0, asks[0].a[0].n), 5200)
    }, { threshold: 0.55 })
    io.observe(el)
    return () => io.disconnect()
  }, [play, add, asks, cite, later, say])

  const left = asks.map((_, i) => i).filter((i) => !turns.includes(i))

  return (
    <div ref={box} className={cn('margin', className)} role="region" aria-label="The DocuMind extension, beside this page" onPointerDownCapture={() => (taken.current = true)} onKeyDownCapture={() => (taken.current = true)}>
      <header className="margin-top">
        <LogoMark className="size-6" />
        <span className="text-[15px] font-semibold tracking-[-0.02em]">DocuMind</span>
        <span className="ml-auto text-[12px] text-muted-foreground">{hint}</span>
      </header>

      <section className="margin-hang" data-state={state} data-near={near || undefined} aria-label="The page you’re on">
        <canvas ref={canvas} className="margin-cord" width={220} height={96} aria-hidden="true" />
        <div className="margin-tag">
          <span className="margin-eyelet" aria-hidden="true" />
          <div className="flex items-start gap-3">
            <span className="margin-mini" aria-hidden="true"><i /><i /><i /><i /></span>
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline gap-1.5 text-[12px]"><b className="font-semibold text-[var(--tag-brand)]">Page</b> <span className="truncate text-[var(--tag-mute)]">{host}</span></p>
              <p className="margin-title"><span>{title}</span></p>
            </div>
          </div>
          <div className="mt-3 flex min-h-[34px] items-center gap-2" aria-live="polite">
            {state === 'loose' && (
              <>
                <button type="button" onClick={add} className="inline-flex h-[34px] items-center gap-1.5 rounded-full bg-brand px-3.5 text-[13.5px] font-medium text-brand-foreground transition-transform active:scale-[0.97]">
                  <Plus className="size-4" /> Add this page
                </button>
                <span className="text-[12.5px] text-muted-foreground">or drag the plug in</span>
              </>
            )}
            {state === 'reading' && <span className="text-[13px] text-[var(--tag-mute)]">Reading it</span>}
            {state === 'added' && <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--tag-good)]"><Check className="size-3.5" /> In your library</span>}
          </div>
        </div>
      </section>

      <div ref={talk} className="margin-talk scrollbar-thin" aria-live="polite">
        {turns.length === 0 && <p className="margin-open">{heading.split('*').map((s, i) => (i % 2 ? <em key={i} className="accent-word">{s}</em> : s))}</p>}
        {turns.map((i) => {
          let w = 0
          return (
            <article key={i} className="margin-turn">
              <h3>{asks[i].q}</h3>
              <p>
                {asks[i].a.map((s, k) => (
                  <span key={k}>
                    {s.t.split(' ').map((word, j) => <span key={j} className="margin-word" style={{ animationDelay: `${120 + w++ * 26}ms` }}>{word} </span>)}
                    <button type="button" onClick={() => cite(i, s.n)} data-on={cited === `${i}-${s.n}` || undefined} className="margin-cite margin-word" style={{ animationDelay: `${120 + w * 26}ms` }} aria-label={`Show passage ${s.n} on the page`}>
                      {s.n}
                    </button>{' '}
                  </span>
                ))}
              </p>
            </article>
          )
        })}
        {left.length > 0 && (
          <div className="margin-asks" role="group" aria-label="Ask the page">
            {left.map((i, k) => (
              <button key={i} type="button" onClick={() => ask(i)} style={{ ['--i' as string]: k }}><span>{asks[i].q}</span></button>
            ))}
          </div>
        )}
      </div>

      <footer className="margin-foot">
        <p className="min-h-[18px] text-[12px] text-muted-foreground" role="status">{cited ? `Highlighted on the page (passage ${cited.split('-')[1]}).` : ''}</p>
        <Link href="/extension#get" className="margin-own">
          <span>Ask your own, on any page</span>
          <span className="margin-send" aria-hidden="true"><ArrowUp className="size-4" /></span>
        </Link>
      </footer>
    </div>
  )
})

/** A line of the page the panel can point at: the highlighter runs across it when it's cited. */
export function Passage({ n, lit, children, className, follow = true }: { n: number; lit: number | null; children: React.ReactNode; className?: string; /** bring the line into view */ follow?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduced = usePrefersReducedMotion()
  const on = lit === n
  useEffect(() => {
    if (on && follow) ref.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
  }, [on, follow, reduced])
  return <span ref={ref} data-lit={on || undefined} className={cn('passage', className)}>{children}</span>
}
