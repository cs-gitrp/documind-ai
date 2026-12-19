'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowDown, ChevronUp, Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTheme } from '@/lib/theme'
import { usePrefersReducedMotion } from '@/lib/motion'
import { Rise } from '@/components/shared/rise'
import { CHAPTERS, type ThreadItem } from './chapters'
import { ThreadCard } from './thread'
import type { World } from './world'

const N = CHAPTERS.length
/** heights, in screens: the flat sheet, each chapter, the map at the end */
const INTRO = 1.1
const EACH = 0.9
const MAP = 1.1
const TOTAL = INTRO + N * EACH + MAP
const PLAY_MS = 6500

/** -1 the sheet, 0..N-1 a chapter, N the map */
const stageAt = (screens: number) => (screens < INTRO ? -1 : Math.min(N, Math.floor((screens - INTRO) / EACH)))
const screensFor = (i: number) => (i < 0 ? 0 : INTRO + i * EACH + 0.12)
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/** The nearest scrolling ancestor: the app's main column, or the page itself. */
export function scrollerOf(el: HTMLElement): HTMLElement {
  let p = el.parentElement
  while (p) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p
    p = p.parentElement
  }
  return document.documentElement
}

export function Story() {
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<HTMLDivElement>(null)
  const world = useRef<World | null>(null)
  const timers = useRef<number[]>([])
  const bar = useRef<HTMLSpanElement>(null)
  const [ready, setReady] = useState(false)
  const [at, setAt] = useState(-1)
  const [run, setRun] = useState(0)
  const [thread, setThread] = useState<ThreadItem[]>([])
  const [menu, setMenu] = useState(false)
  const [playing, setPlaying] = useState(false)
  const reduced = usePrefersReducedMotion()
  const { resolved } = useTheme()
  const router = useRouter()

  /* the 3D engine loads only as the section comes near, and draws only while it's on screen */
  useEffect(() => {
    const el = stage.current
    const cv = canvas.current
    const lb = labels.current
    if (!el || !cv || !lb) return
    let dead = false
    let near = false
    let asked = false
    let w: World | null = null
    const fit = () => {
      if (!w) return
      const r = el.getBoundingClientRect()
      w.resize(r.width, r.height)
      // room for the words: beside the drawing on a wide screen, under it on a narrow one
      if (r.width >= 900) w.setOffset(0.17, 0.03)
      else w.setOffset(0, -0.1)
    }
    const load = async () => {
      asked = true
      try {
        const { World: W } = await import('./world')
        if (dead) return
        w = new W(cv, lb, { reduced, onPick: (href) => router.push(href) })
        world.current = w
        w.setTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light')
        fit()
        if (near) w.start()
        setReady(true)
      } catch {
        // no WebGL here: the words and the conversation still tell the story
      }
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    const io = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting
        if (near && !asked) void load()
        if (near) w?.start()
        else w?.stop()
      },
      { rootMargin: '35% 0px' },
    )
    io.observe(el)
    return () => {
      dead = true
      io.disconnect()
      ro.disconnect()
      w?.dispose()
      world.current = null
      setReady(false)
    }
  }, [reduced, router])

  useEffect(() => world.current?.setTheme(resolved), [resolved, ready])

  /* scrolling picks the chapter; on the first screen it also tips the sheet up into the world */
  useEffect(() => {
    const el = section.current
    if (!el) return
    const root = scrollerOf(el)
    const page = root === document.documentElement
    const target: HTMLElement | Window = page ? window : root
    let raf = 0
    const read = () => {
      raf = 0
      const top = el.getBoundingClientRect().top - (page ? 0 : root.getBoundingClientRect().top)
      const screen = stage.current?.clientHeight || root.clientHeight
      const s = Math.max(0, -top / screen)
      const i = stageAt(s)
      setAt(i)
      if (i === -1) {
        const t = clamp01((s - 0.1) / (INTRO - 0.1))
        world.current?.look({ at: [-0.4, -0.2], dist: 47 - t * 4, tilt: 88 - t * 50, turn: t * 45 })
      } else if (i === N) {
        // the map lies down again as the page takes over
        const t = clamp01((s - (INTRO + N * EACH + MAP * 0.55)) / 0.5)
        world.current?.look({ at: [2.6, -2.4], dist: 58, tilt: 34 + t * 50, turn: 45 - t * 45 })
      }
      const inside = i >= 0 && i < N ? (s - INTRO - i * EACH) / EACH : 0
      if (bar.current) bar.current.style.transform = `scaleX(${clamp01((Math.max(0, i) + inside) / N)})`
    }
    const onScroll = () => {
      raf ||= requestAnimationFrame(read)
    }
    read()
    target.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      target.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [ready])

  /* a chapter plays */
  useEffect(() => {
    const w = world.current
    setThread([])
    w?.clear(['core'])
    if (at === -1) {
      w?.light(['core'])
      return
    }
    if (at === N) {
      w?.showAll()
      return
    }
    const ch = CHAPTERS[at]
    w?.look(ch.view)
    ch.beats.forEach((b) => {
      const play = () => {
        if (world.current) b.run?.(world.current)
        if (b.say) setThread((t) => [...t, b.say!])
      }
      if (reduced) play()
      else timers.current.push(window.setTimeout(play, b.at))
    })
    return () => {
      timers.current.forEach(clearTimeout)
      timers.current = []
    }
  }, [at, run, ready, reduced])

  const go = useCallback((i: number) => {
    const el = section.current
    if (!el) return
    setMenu(false)
    const root = scrollerOf(el)
    const base = el.getBoundingClientRect().top - (root === document.documentElement ? 0 : root.getBoundingClientRect().top) + root.scrollTop
    const screen = stage.current?.clientHeight || root.clientHeight
    const to = i > N ? base + el.offsetHeight : base + screensFor(i) * screen
    root.scrollTo({ top: to, behavior: Math.abs(to - root.scrollTop) < screen * 1.6 ? 'smooth' : 'instant' })
  }, [])

  /* play: the tour turns its own pages, until the person scrolls or stops it */
  useEffect(() => {
    if (!playing) return
    if (at >= N) {
      setPlaying(false)
      return
    }
    const t = window.setTimeout(() => go(at + 1), at < 0 ? 1600 : PLAY_MS)
    const stop = () => setPlaying(false)
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchmove', stop, { passive: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchmove', stop)
    }
  }, [playing, at, go])

  useEffect(() => {
    if (!menu) return
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    const press = (e: PointerEvent) => !(e.target as HTMLElement).closest('[data-tour-menu]') && setMenu(false)
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', press)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', press)
    }
  }, [menu])

  const play = (from: number) => {
    go(from)
    setPlaying(true)
  }
  const ch = at >= 0 && at < N ? CHAPTERS[at] : null
  const headline = 'font-display text-[clamp(1.65rem,1rem+2.2vw,3rem)] !leading-[1.06]'

  return (
    <section ref={section} id="tour" aria-label="How DocuMind works: a tour" className="relative" style={{ height: `calc(var(--screen) * ${TOTAL + 1})` }}>
      <div ref={stage} className="tour-stage sticky top-0 h-[var(--screen)] overflow-hidden">
        <canvas ref={canvas} className={cn('absolute inset-0 size-full transition-opacity duration-700', ready ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
        <div ref={labels} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />

        {/* the sheet */}
        <div className={cn('tour-title absolute inset-0 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-500', at !== -1 && 'pointer-events-none invisible opacity-0')}>
          <p className="label-mono">The whole thing, on one sheet</p>
          <h2 className="mt-5 font-display text-[clamp(2.4rem,1.2rem+4.4vw,4.8rem)]">
            <Rise key={String(at === -1)} text={'Follow one question\nall the *way*'} />
          </h2>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted-foreground">From a file on your desk to an answer you can check. Scroll, and each part is inked in as it does its job.</p>
          <div className="mt-7 flex items-center gap-2">
            <button onClick={() => play(0)} className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-ink-foreground shadow-raised transition hover:opacity-90 active:scale-[0.98]">
              <Play className="size-3.5 fill-current" /> Play the tour
            </button>
            <button onClick={() => go(N + 1)} className="inline-flex h-10 items-center rounded-full px-4 text-sm text-muted-foreground transition hover:text-foreground">
              Skip it
            </button>
          </div>
          <ArrowDown className="tour-nudge mt-8 size-4 text-muted-foreground" aria-hidden="true" />
        </div>

        {at >= 0 && <div className="tour-scrim pointer-events-none absolute inset-0" aria-hidden="true" />}

        {/* the words */}
        <div className="pointer-events-none absolute inset-x-0 bottom-24 px-6 sm:px-10 min-[900px]:bottom-auto min-[900px]:top-1/2 min-[900px]:w-[min(31rem,40%)] min-[900px]:-translate-y-1/2" aria-live="polite">
          {ch && (
            <div key={ch.id}>
              <h3 className={headline}>
                <Rise text={ch.title} />
              </h3>
              <p className="tour-fade mt-4 max-w-[25rem] text-[clamp(14px,0.85rem+0.15vw,16px)] leading-relaxed text-muted-foreground">{ch.text}</p>
            </div>
          )}
          {at === N && (
            <div>
              <h3 className={headline}>
                <Rise text={'That’s DocuMind.\nNow make it *yours*'} />
              </h3>
              <p className="tour-fade mt-4 max-w-[24rem] text-[15px] leading-relaxed text-muted-foreground">Every block is a real part of the app. Point at one to see its name; click to go there.</p>
            </div>
          )}
        </div>

        {/* the conversation */}
        <div className="pointer-events-none absolute right-5 top-5 flex w-[min(19rem,calc(100%-2.5rem))] flex-col items-start gap-2.5 sm:right-8 sm:top-8">
          {thread.slice(-3).map((item, i) => (
            <div key={`${at}-${run}-${i}-${item.kind}`} className="tour-card w-full">
              <ThreadCard item={item} />
            </div>
          ))}
        </div>

        {/* the controls */}
        <div className={cn('absolute inset-x-0 bottom-0 flex items-end gap-2 px-6 pb-6 transition-opacity duration-500 sm:px-10', at === -1 && 'invisible opacity-0')}>
          <div className="relative mr-2 w-40 sm:w-72" data-tour-menu>
            {menu && (
              <ol className="absolute bottom-full left-0 mb-3 w-64 overflow-hidden rounded-xl border border-border bg-popover/95 p-1.5 shadow-float backdrop-blur-md animate-in fade-in-0 slide-in-from-bottom-2 duration-200">
                {CHAPTERS.map((c, i) => (
                  <li key={c.id}>
                    <button
                      onClick={() => go(i)}
                      aria-current={i === at ? 'step' : undefined}
                      className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-accent', i === at ? 'bg-accent font-medium' : 'text-muted-foreground')}
                    >
                      <span className="font-mono text-[10.5px] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                      {c.name}
                      {i < at && <span className="ml-auto size-1.5 rounded-full bg-brand" />}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <button onClick={() => setMenu((m) => !m)} aria-expanded={menu} className="label-mono flex items-center gap-2 py-2 hover:!text-foreground">
              <span className="tabular-nums">
                {String(Math.min(N, Math.max(1, at + 1))).padStart(2, '0')}/{N}
              </span>
              <span className="truncate">{ch?.name ?? 'The map'}</span>
              <ChevronUp className={cn('size-3 transition-transform', menu && 'rotate-180')} />
            </button>
            <span className="block h-0.5 overflow-hidden rounded-full bg-border">
              <span ref={bar} style={{ transform: 'scaleX(0)' }} className="block h-full w-full origin-left bg-brand" />
            </span>
          </div>
          <TourButton label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? setPlaying(false) : at >= N ? play(0) : setPlaying(true))}>
            {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
          </TourButton>
          {ch && (
            <TourButton label="Replay" onClick={() => setRun((r) => r + 1)}>
              <RotateCcw className="size-3.5" />
            </TourButton>
          )}
          <TourButton label="Skip the tour" className="ml-auto" onClick={() => go(N + 1)}>
            <SkipForward className="size-3.5" />
          </TourButton>
        </div>
      </div>
    </section>
  )
}

function TourButton({ label, onClick, children, className }: { label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn('inline-flex h-9 items-center gap-2 rounded-full border border-border bg-popover/80 px-3 text-xs font-medium shadow-soft backdrop-blur-md transition hover:bg-popover active:scale-95', className)}
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
