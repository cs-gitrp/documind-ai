'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ArrowUp, AudioLines, CalendarDays, Check, FileText, GitFork, LayoutTemplate, Layers, MousePointer2, NotebookPen, Pause, Play, Sparkles, SquareKanban, Table2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { FileBadge, GithubIcon, LogoMark } from '@/components/shared/brand'
import { NotionMark } from '@/components/connectors/app-icon'

/**
 * The film: one question going all the way, in the product's own interface, with a cursor doing the clicking. It's
 * live HTML on a clock rather than a video, so it's sharp at any size, follows the theme, pauses, and jumps to any
 * scene. Everything is placed on a 640 by 600 board and scaled to fit.
 */

const BOARD = { w: 640, h: 600 }
const QUESTION = 'How did Northwind do in Q3?'

const SCENES = ['Ask', 'Read', 'Answer', 'Prove', 'Make', 'Act', 'Beside'] as const

const LINES: { t: string; hit?: boolean }[] = [
  { t: 'Northwind Analytics closed the third quarter of 2026 with ' },
  { t: 'revenue of 48.2 million dollars, up 18 percent year over year.', hit: true },
  { t: ' Growth was driven by the Atlas data platform, which now accounts for 61 percent of total revenue. ' },
  { t: 'Gross margin improved to 72 percent from 68 percent', hit: true },
  { t: ' a year earlier, mainly because of lower cloud hosting costs. The company added 214 net new enterprise customers in the quarter, bringing the total to 3,180.' },
]

const MAKES = [
  { icon: LayoutTemplate, label: 'Explainer page' },
  { icon: GitFork, label: 'Diagram' },
  { icon: Table2, label: 'Table across files' },
  { icon: Layers, label: 'Flashcards and quiz' },
  { icon: AudioLines, label: 'Audio overview' },
  { icon: NotebookPen, label: 'Notebook' },
]
const ACTS = [
  { mark: <NotionMark className="size-4" />, label: 'Notion' },
  { mark: <CalendarDays className="size-4 text-[#3b76d9]" />, label: 'Google Calendar' },
  { mark: <SquareKanban className="size-4 text-[#5e6ad2]" />, label: 'Linear and Jira' },
  { mark: <GithubIcon className="size-4" />, label: 'GitHub' },
]

const words = (text: string) =>
  text.split(' ').map((w, i) => (
    <span key={i} data-w className="opacity-0">
      {w}{' '}
    </span>
  ))

const Num = ({ n }: { n: number }) => (
  <span data-cite={n} className="mx-0.5 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-md bg-highlight font-mono text-[13px] font-semibold text-foreground">{n}</span>
)

/** The curves from the tag on the left to each row on the right. */
function Branches({ rows, top, gap }: { rows: number; top: number; gap: number }) {
  return (
    <svg className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => {
        const y = top + i * gap
        return <path key={i} data-branch pathLength={1} d={`M 172 300 C 225 300, 215 ${y}, 268 ${y}`} fill="none" stroke="var(--brand)" strokeWidth="1.6" strokeDasharray="1" strokeDashoffset="1" opacity="0.75" />
      })}
    </svg>
  )
}

export function Film({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const typed = useRef<HTMLSpanElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  const [playing, setPlaying] = useState(true)
  const [scene, setScene] = useState(0)
  const reduced = usePrefersReducedMotion()
  const want = useRef(true)
  const seen = useRef(false)

  /* fit the board */
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const s = Math.min(e.contentRect.width / BOARD.w, e.contentRect.height / BOARD.h)
      board.current?.style.setProperty('transform', `translate(-50%, -50%) scale(${s})`)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* the script */
  useEffect(() => {
    const root = board.current
    if (!root) return
    const q = gsap.utils.selector(root)
    const $ = (name: string) => q(name.startsWith('[') ? name : `[data-f="${name}"]`)
    const centre = (el: Element): [number, number] => {
      // where it sits on the board, whatever the scale
      const b = root.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      const k = b.width / BOARD.w || 1
      return [(r.left - b.left + r.width / 2) / k, (r.top - b.top + r.height / 2) / k]
    }
    const ctx = gsap.context(() => {
      const t = gsap.timeline({
        repeat: -1,
        repeatDelay: 0.4,
        paused: true,
        defaults: { ease: 'expo.out', duration: 0.7 },
        onUpdate: () => {
          const now = t.time()
          const starts = SCENES.map((s) => t.labels[s])
          let at = 0
          starts.forEach((s, i) => now >= s && (at = i))
          setScene(at)
          bars.current.forEach((b, i) => {
            if (!b) return
            const from = starts[i]
            const to = starts[i + 1] ?? t.duration()
            b.style.transform = `scaleX(${Math.max(0, Math.min(1, (now - from) / (to - from)))})`
          })
        },
      })
      tl.current = t

      const cursor = $('cursor')
      const move = (x: number | (() => number), y: number | (() => number), at?: gsap.Position) => t.to(cursor, { x, y, duration: 0.85, ease: 'power3.inOut' }, at)
      const to = (name: string, at?: gsap.Position) => {
        const el = $(name)[0]
        return move(() => centre(el)[0], () => centre(el)[1], at)
      }
      const press = (name: string) => {
        const el = $(name)
        t.to(cursor, { scale: 0.82, duration: 0.12, ease: 'power2.out' })
          .fromTo($('ripple'), { scale: 0.2, autoAlpha: 0.6 }, { scale: 1.5, autoAlpha: 0, duration: 0.5 }, '<')
          .to(el, { scale: 0.96, duration: 0.12 }, '<')
          .to(el, { scale: 1, duration: 0.4, ease: 'back.out(3)' })
          .to(cursor, { scale: 1, duration: 0.25 }, '<')
      }
      const recede = (name: string, at: gsap.Position = '<') => t.to($(name), { scale: 0.92, filter: 'blur(5px)', autoAlpha: 0.35, duration: 0.6 }, at)
      const leave = (name: string, at: gsap.Position = '<') => t.to($(name), { scale: 0.9, autoAlpha: 0, filter: 'blur(8px)', duration: 0.4, ease: 'power2.in' }, at)
      const enter = (name: string, at?: gsap.Position, y = 34) => t.fromTo($(name), { autoAlpha: 0, y, scale: 0.94, filter: 'blur(6px)' }, { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)' }, at)

      /* 1 ask */
      t.addLabel('Ask')
      t.set(cursor, { x: 600, y: 560, autoAlpha: 0, scale: 1 })
      t.set(typed.current, { textContent: '' })
      enter('ask')
      t.to(cursor, { autoAlpha: 1, duration: 0.3 }, '<0.2')
      to('field', '<')
      press('field')
      t.to($('hint'), { autoAlpha: 0, duration: 0.2 }, '<')
      const type = { n: 0 }
      t.to(type, {
        n: QUESTION.length,
        duration: 1.5,
        ease: 'none',
        onUpdate: () => {
          if (typed.current) typed.current.textContent = QUESTION.slice(0, Math.round(type.n))
        },
      })
      t.fromTo($('send'), { opacity: 0.35 }, { opacity: 1, duration: 0.3 }, '<0.2')
      to('send')
      press('send')
      leave('ask', '<0.1')

      /* 2 read */
      t.addLabel('Read', '-=0.1')
      t.fromTo($('read'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 'Read')
      t.to(cursor, { x: 560, y: 520, duration: 0.8 }, '<')
      t.fromTo($('reading'), { y: 120 }, { y: -70, duration: 4.2, ease: 'none' }, '<')
      enter('chip', '<0.1', 16)
      t.fromTo(q('[data-hit]'), { backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%', duration: 0.9, stagger: 0.75, ease: 'power2.inOut' }, '<0.9')
      t.to($('chip-a'), { autoAlpha: 0, y: -10, duration: 0.3 }, '>-0.2').fromTo($('chip-b'), { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4 }, '<0.1')

      /* 3 answer */
      t.addLabel('Answer', '+=0.55')
      t.to($('read'), { autoAlpha: 0, filter: 'blur(8px)', duration: 0.5 }, 'Answer')
      leave('chip', '<')
      enter('answer', '<0.15')
      t.fromTo(q('[data-f="answer"] [data-w], [data-f="answer"] [data-cite]'), { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.3, stagger: 0.055 }, '<0.25')
      t.fromTo($('checked'), { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(2.2)' }, '>0.1')
      t.to({}, { duration: 0.5 })

      /* 4 prove */
      t.addLabel('Prove')
      to('[data-cite="1"]', 'Prove')
      press('[data-cite="1"]')
      recede('answer')
      enter('page', '<0.05', 60)
      t.fromTo($('mark'), { backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%', duration: 1.1, ease: 'power2.inOut' }, '<0.5')
      t.to(cursor, { x: 520, y: 470, duration: 1 }, '<')
      t.to({}, { duration: 1 })
      leave('page', '>')
      t.to($('answer'), { scale: 1, filter: 'blur(0px)', autoAlpha: 1, duration: 0.5 }, '<0.1')

      /* 5 make */
      t.addLabel('Make')
      enter('turn', 'Make', 14)
      to('turn', '<0.1')
      press('turn')
      leave('answer', '<')
      leave('turn', '<0.1')
      t.fromTo($('tree1'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, '<0.25')
      t.fromTo($('root1'), { scale: 0, x: 180 }, { scale: 1, x: 0, duration: 0.8, ease: 'back.out(1.5)' }, '<')
      t.fromTo(q('[data-f="tree1"] [data-branch]'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, stagger: 0.06 }, '<0.35')
      t.fromTo(q('[data-f="tree1"] [data-row]'), { autoAlpha: 0, x: -30, scale: 0.85 }, { autoAlpha: 1, x: 0, scale: 1, duration: 0.6, stagger: 0.07, ease: 'back.out(1.7)' }, '<0.15')
      t.fromTo(q('[data-f="tree1"] [data-busy]'), { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2, stagger: 0.2 }, '<0.8')
      t.fromTo(q('[data-f="tree1"] [data-done]'), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.4, stagger: 0.2, ease: 'back.out(2.4)' }, '<0.1')
      to('row-1', '<0.5')
      press('row-1')
      t.to($('tree1'), { filter: 'blur(5px)', autoAlpha: 0.3, scale: 0.94, duration: 0.5 }, '<0.1')
      enter('diagram', '<0.1')
      t.fromTo(q('[data-f="diagram"] [data-line]'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.7, stagger: 0.12 }, '<0.3')
      t.fromTo(q('[data-f="diagram"] [data-box]'), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.5, stagger: 0.12, ease: 'back.out(2)' }, '<0.2')
      const rev = { v: 0 }
      t.fromTo(rev, { v: 0 }, { v: 48.2, duration: 1, ease: 'power2.out', onUpdate: () => $('rev').forEach((e) => (e.textContent = `$${rev.v.toFixed(1)}M`)) }, '<')
      t.to({}, { duration: 0.7 })

      /* 6 act */
      t.addLabel('Act')
      leave('diagram', 'Act')
      t.to($('tree1'), { autoAlpha: 0, duration: 0.3 }, '<')
      t.fromTo($('tree2'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2 }, '<0.2')
      t.fromTo($('root2'), { scale: 0, x: 120 }, { scale: 1, x: 0, duration: 0.8, ease: 'back.out(1.5)' }, '<')
      t.fromTo(q('[data-f="tree2"] [data-branch]'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, stagger: 0.07 }, '<0.3')
      t.fromTo(q('[data-f="tree2"] [data-row]'), { autoAlpha: 0, x: -30, scale: 0.85 }, { autoAlpha: 1, x: 0, scale: 1, duration: 0.6, stagger: 0.08, ease: 'back.out(1.7)' }, '<0.15')
      to('act-1', '<0.5')
      press('act-1')
      t.to($('tree2'), { filter: 'blur(5px)', autoAlpha: 0.3, scale: 0.94, duration: 0.5 }, '<0.1')
      enter('approve', '<0.1')
      to('yes', '<0.4')
      press('yes')
      t.to($('yes'), { backgroundColor: 'var(--success)', duration: 0.3 }, '<')
      t.set($('yes-a'), { autoAlpha: 0 }, '<').fromTo($('yes-b'), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.4, ease: 'back.out(2.2)' }, '<0.05')
      t.to({}, { duration: 1.3 })
      leave('approve', '>')
      t.to($('tree2'), { autoAlpha: 0, duration: 0.4 }, '<')

      /* 7 anywhere: on someone else's page, with DocuMind in its margin */
      t.addLabel('Beside')
      enter('web', 'Beside', 50)
      t.set($('web-mark'), { backgroundSize: '0% 100%' }, '<')
      t.fromTo($('tile'), { autoAlpha: 0, scale: 0.5 }, { autoAlpha: 1, scale: 1, duration: 0.6, ease: 'back.out(2.2)' }, '<0.4')
      to('tile', '<0.1')
      press('tile')
      t.to($('tile'), { autoAlpha: 0, scale: 0.6, duration: 0.25 }, '<0.2')
      t.to($('web'), { x: -62, duration: 0.8 }, '<')
      t.fromTo($('side'), { autoAlpha: 0, x: 150, rotate: 4 }, { autoAlpha: 1, x: 0, rotate: 0, duration: 0.95, ease: 'back.out(1.25)' }, '<')
      t.fromTo($('side-cord'), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, '<0.35')
      t.fromTo(q('[data-f="side"] [data-w], [data-f="side"] [data-cite]'), { opacity: 0, y: 5 }, { opacity: 1, y: 0, duration: 0.28, stagger: 0.05 }, '<0.45')
      to('side-cite', '>-0.1')
      press('side-cite')
      t.to($('web-mark'), { backgroundSize: '100% 100%', duration: 1, ease: 'power2.inOut' }, '<0.1')
      t.to({}, { duration: 1.5 })
      t.to([$('web'), $('side')], { autoAlpha: 0, scale: 0.94, filter: 'blur(8px)', duration: 0.45, ease: 'power2.in' })
      t.to(cursor, { autoAlpha: 0, duration: 0.3 }, '<')
      t.set([$('web'), $('side')], { filter: 'none' })

      if (reduced) {
        // no loop: rest on the answer; the scene buttons still step through it
        t.pause(t.labels.Prove - 0.05)
        want.current = false
        setPlaying(false)
      }
    }, root)

    const io = new IntersectionObserver(([e]) => {
      seen.current = e.isIntersecting
      if (seen.current && want.current) tl.current?.play()
      else tl.current?.pause()
    }, { threshold: 0.15 })
    io.observe(root)
    return () => {
      io.disconnect()
      ctx.revert()
      tl.current = null
    }
  }, [reduced])

  const toggle = useCallback(() => {
    want.current = !want.current
    setPlaying(want.current)
    if (want.current && seen.current) tl.current?.play()
    else tl.current?.pause()
  }, [])
  const jump = (i: number) => {
    const t = tl.current
    if (!t) return
    if (reduced) {
      // show the end of the scene rather than its motion
      const next = t.labels[SCENES[i + 1]] ?? t.duration()
      t.pause(Math.max(0, next - 0.6))
      setScene(i)
      return
    }
    t.seek(SCENES[i], false)
    want.current = true
    setPlaying(true)
    t.play()
  }

  return (
    <figure className={cn('relative flex min-h-0 flex-col', className)}>
      <div ref={box} className="relative min-h-0 flex-1" role="img" aria-label="A short film of DocuMind: a question is typed, the documents are read, a cited answer appears, the citation opens the original page, the answer becomes a diagram, a date is added to a calendar after approval, and on another website DocuMind opens beside the page and lights up the line it answered from.">
        <div ref={board} className="film-board absolute left-1/2 top-1/2 origin-center" style={{ width: BOARD.w, height: BOARD.h }} aria-hidden="true">
          {/* 1 ask */}
          <div data-f="ask" className="film-card absolute left-[70px] top-[215px] w-[500px] p-6 opacity-0">
            <div data-f="field" className="relative min-h-[38px] text-[21px]">
              <span data-f="hint" className="absolute text-muted-foreground/70">What would you like to know?</span>
              <span ref={typed} />
              <span className="ml-px inline-block h-6 w-[2px] translate-y-1 animate-caret bg-brand" />
            </div>
            <div className="mt-6 flex items-center gap-2 text-[14px] text-muted-foreground">
              <FileBadge filename="northwind.txt" size="sm" /> Northwind Q3 2026 business review
              <span data-f="send" className="ml-auto flex size-10 items-center justify-center rounded-xl bg-brand text-brand-foreground"><ArrowUp className="size-5" /></span>
            </div>
          </div>

          {/* 2 read */}
          <div data-f="read" className="absolute inset-0 overflow-hidden opacity-0 [mask-image:linear-gradient(transparent,black_30%,black_70%,transparent)]">
            <p data-f="reading" className="px-8 pt-10 font-display text-[33px] !leading-[1.42] !tracking-[-0.02em] text-foreground/30">
              {LINES.map((l, i) => (l.hit ? <span key={i} data-hit className="film-hit text-foreground">{l.t}</span> : <span key={i}>{l.t}</span>))}
            </p>
          </div>
          <div data-f="chip" className="absolute left-1/2 top-[278px] -ml-[118px] flex h-11 w-[236px] items-center justify-center rounded-xl bg-ink text-[16px] font-medium text-ink-foreground opacity-0 shadow-float">
            <span data-f="chip-a" className="absolute flex items-center gap-2"><Sparkles className="size-4" /> Reading your files</span>
            <span data-f="chip-b" className="absolute flex items-center gap-2 opacity-0"><Check className="size-4" /> 2 passages found</span>
          </div>

          {/* 3 answer */}
          <div data-f="answer" className="film-card absolute left-[60px] top-[150px] w-[520px] p-7 opacity-0">
            <p className="label-mono !text-[12px]">{QUESTION}</p>
            <p className="mt-4 text-[22px] leading-[1.55]">
              {words('A strong quarter. Revenue reached $48.2 million, up 18% on the year before.')}
              <Num n={1} /> {words('Gross margin rose to 72%, mostly from cheaper cloud hosting.')}
              <Num n={2} />
            </p>
            <p data-f="checked" className="mt-5 inline-flex origin-left items-center gap-2 rounded-full border border-success/40 px-3.5 py-1.5 text-[14px] text-success opacity-0">
              <Check className="size-4" /> Both claims checked against the page
            </p>
          </div>

          {/* 4 prove */}
          <div data-f="page" className="film-card absolute left-[95px] top-[95px] w-[450px] opacity-0 shadow-float">
            <p className="flex items-center gap-2.5 border-b border-border px-5 py-3.5 text-[14px]"><FileText className="size-4 text-muted-foreground" /> Northwind Q3 2026 business review <span className="ml-auto text-muted-foreground">page 1</span></p>
            <div className="space-y-4 px-8 py-7 text-[16.5px] leading-[1.75]">
              <p className="font-semibold">Executive summary</p>
              <p>
                Northwind Analytics closed the third quarter of 2026 with <span data-f="mark" className="film-hit">revenue of 48.2 million dollars, up 18 percent year over year.</span>{' '}
                <span className="text-muted-foreground">Growth was driven by the Atlas data platform, which now accounts for 61 percent of total revenue.</span>
              </p>
            </div>
          </div>

          {/* 5 make */}
          <button data-f="turn" tabIndex={-1} className="absolute left-1/2 top-[440px] -ml-[96px] flex h-12 w-[192px] items-center justify-center gap-2 rounded-xl bg-ink text-[16px] font-medium text-ink-foreground opacity-0 shadow-float"><Sparkles className="size-4" /> Make something</button>
          <div data-f="tree1" className="absolute inset-0 opacity-0">
            <Branches rows={6} top={70} gap={92} />
            <div className="absolute left-[20px] top-[300px] w-[152px] -translate-y-1/2"><span data-f="root1" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-highlight text-[17px] font-semibold text-foreground">This answer</span></div>
            {MAKES.map((m, i) => (
              <div key={m.label} className="absolute left-[268px] w-[345px]" style={{ top: 70 + i * 92 - 29 }}>
                <div data-row data-f={`row-${i}`} className="film-card flex h-[58px] items-center gap-3 px-4 text-[16px]">
                  <m.icon className="size-5 text-brand" /> {m.label}
                  <span className="relative ml-auto h-6 w-[76px] text-[12.5px]">
                    <span data-busy className="absolute inset-0 flex items-center justify-center rounded-md bg-surface-2 text-muted-foreground">Making</span>
                    <span data-done className="absolute inset-0 flex items-center justify-center gap-1 rounded-md bg-success/15 text-success opacity-0"><Check className="size-3.5" /> Ready</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
          <div data-f="diagram" className="film-card absolute left-[70px] top-[120px] w-[500px] p-6 opacity-0 shadow-float">
            <svg viewBox="0 0 450 290" className="w-full">
              {[85, 225, 365].map((x) => <path key={x} data-line pathLength={1} strokeDasharray="1" strokeDashoffset="1" d={`M225 74 C 225 140, ${x} 110, ${x} 176`} fill="none" stroke="var(--brand)" strokeWidth="2" />)}
              <g data-box style={{ transformBox: 'fill-box', transformOrigin: 'center' }}><rect x="135" y="18" width="180" height="56" rx="12" fill="var(--ink)" /><text x="225" y="53" textAnchor="middle" fontSize="20" fontWeight="600" fill="var(--ink-foreground)">Northwind Q3</text></g>
              {([['Revenue', '$48.2M', 85, 'rev'], ['Gross margin', '72%', 225, ''], ['Customers', '3,180', 365, '']] as const).map(([l, v, x, f]) => (
                <g key={l} data-box style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                  <rect x={x - 64} y="176" width="128" height="84" rx="12" fill="var(--card)" stroke="var(--border)" />
                  <text data-f={f || undefined} x={x} y="216" textAnchor="middle" fontSize="25" fontWeight="600" fill="var(--foreground)">{v}</text>
                  <text x={x} y="241" textAnchor="middle" fontSize="13.5" fill="var(--muted-foreground)">{l}</text>
                </g>
              ))}
            </svg>
          </div>

          {/* 6 act */}
          <div data-f="tree2" className="absolute inset-0 opacity-0">
            <Branches rows={4} top={150} gap={100} />
            <div className="absolute left-[20px] top-[300px] w-[152px] -translate-y-1/2"><span data-f="root2" className="flex h-12 items-center justify-center rounded-xl bg-ink text-[17px] font-semibold text-ink-foreground">Send it to</span></div>
            {ACTS.map((m, i) => (
              <div key={m.label} className="absolute left-[268px] w-[300px]" style={{ top: 150 + i * 100 - 30 }}>
                <div data-row data-f={`act-${i}`} className="film-card flex h-[60px] items-center gap-3 px-4 text-[16.5px]">
                  <span className="flex size-9 items-center justify-center rounded-lg border border-border bg-surface">{m.mark}</span> {m.label}
                </div>
              </div>
            ))}
          </div>
          <div data-f="approve" className="film-card absolute left-[120px] top-[185px] w-[400px] p-6 opacity-0 shadow-float">
            <p className="flex items-center gap-2.5 text-[18px] font-semibold"><CalendarDays className="size-5 text-[#3b76d9]" /> Add this to your calendar?</p>
            <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[16px]">SOC 2 re-certification due<span className="block text-[14px] text-muted-foreground">Tuesday 15 December 2026, from page 1</span></p>
            <div className="mt-5 flex gap-2.5 text-[15px] font-medium">
              <span data-f="yes" className="relative flex h-11 flex-1 items-center justify-center rounded-xl bg-ink text-ink-foreground">
                <span data-f="yes-a">Approve</span>
                <span data-f="yes-b" className="absolute flex items-center gap-2 text-white opacity-0"><Check className="size-4" /> Added</span>
              </span>
              <span className="flex h-11 items-center rounded-xl border border-border px-4 text-muted-foreground">Cancel</span>
            </div>
          </div>

          {/* 7 anywhere */}
          <div data-f="web" className="sheet absolute left-[78px] top-[72px] w-[450px] rounded-[5px_14px_12px_5px] px-9 py-9 opacity-0 shadow-float">
            <p className="text-[13.5px] text-muted-foreground">Any page you’re reading</p>
            <p className="mt-2 text-[34px] font-semibold leading-[1.05] tracking-[-0.04em]">How to buy a fig</p>
            <p className="mt-5 w-[300px] text-[17px] leading-[1.7]">
              <span data-f="web-mark" className="film-hit">A fig stops ripening the moment it leaves the tree, so a hard one will stay hard.</span>{' '}
              <span className="text-muted-foreground">Choose one that gives a little when you press it and droops at the neck. They don’t keep, so eat them within two days.</span>
            </p>
          </div>
          <span data-f="tile" className="absolute left-[432px] top-[430px] flex h-[52px] w-[72px] items-center rounded-2xl bg-[#1d1b18] pl-2.5 opacity-0 shadow-float ring-1 ring-white/15">
            <LogoMark className="size-8 [&_rect:first-child]:fill-transparent [&_.fill-ink-foreground]:fill-[#f2eee7]" />
            <span className="ml-2 grid grid-cols-2 gap-[3px] opacity-50">{Array.from({ length: 6 }, (_, i) => <i key={i} className="size-[3px] rounded-full bg-white" />)}</span>
          </span>
          <div data-f="side" className="film-card absolute left-[352px] top-[112px] h-[392px] w-[268px] overflow-hidden opacity-0 shadow-float">
            <p className="flex items-center gap-2 border-b border-border px-4 py-3 text-[14px] font-semibold"><LogoMark className="size-5" /> DocuMind</p>
            <svg className="absolute left-0 top-[46px] z-10 h-[52px] w-full overflow-visible"><path data-f="side-cord" pathLength={1} strokeDasharray="1" strokeDashoffset="1" d="M134 0 C 130 14, 139 26, 134 41" fill="none" stroke="#d9532a" strokeWidth="5" strokeLinecap="round" /></svg>
            <div className="sheet mx-3.5 mt-7 rounded-2xl px-4 pb-3 pt-6 shadow-raised"><p className="text-[14.5px] font-semibold leading-tight">How to buy a fig</p><p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-[oklch(0.42_0.12_150)]"><Check className="size-3.5" /> In your library</p></div>
            <p className="px-4 pt-5 text-[17px] font-semibold leading-[1.2] tracking-[-0.02em]">Will a hard one ripen at home?</p>
            <p className="px-4 pt-2.5 text-[15px] leading-[1.6]">{words('No. It stops ripening when it’s picked, so it stays hard.')}<span data-f="side-cite" className="inline-block"><Num n={1} /></span></p>
          </div>

          {/* the cursor */}
          <div data-f="cursor" className="absolute left-0 top-0 z-10 opacity-0">
            <span data-f="ripple" className="absolute -left-6 -top-6 size-12 rounded-full bg-brand/40 opacity-0" />
            <MousePointer2 className="size-7 -translate-x-1 -translate-y-1 fill-foreground text-background drop-shadow-md" strokeWidth={1.4} />
          </div>
        </div>
      </div>

      <figcaption className="mx-auto mt-2 flex w-full max-w-[30rem] shrink-0 items-center gap-2">
        <button onClick={toggle} className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground" aria-label={playing ? 'Pause the film' : 'Play the film'}>
          {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
        </button>
        {SCENES.map((s, i) => (
          <button key={s} onClick={() => jump(i)} className="group min-w-0 flex-1 py-1.5 text-left" aria-current={i === scene ? 'step' : undefined}>
            <span className="block h-0.5 overflow-hidden rounded-full bg-border">
              <span ref={(el) => { bars.current[i] = el }} className="block h-full origin-left bg-brand" style={{ transform: 'scaleX(0)' }} />
            </span>
            <span className={cn('mt-1.5 block truncate text-[11px] transition-colors', i === scene ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground')}>{s}</span>
          </button>
        ))}
      </figcaption>
    </figure>
  )
}
