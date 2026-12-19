'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { Rise } from '@/components/shared/rise'
import { REPO, type Spec } from './facts'

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** The app's scrolling column (pages scroll inside #main, not the window). */
export function scroller(): HTMLElement {
  return document.getElementById('main') ?? document.documentElement
}

/**
 * How far an element has travelled through the view, 0 as its top enters at the bottom, 1 as its bottom leaves at
 * the top. Written to a CSS variable on the element (--p) every frame it changes, so nothing re-renders; `onStep`
 * hears it too, for the figures that need a number rather than a style.
 */
export function useTravel<T extends HTMLElement>(onStep?: (p: number) => void) {
  const ref = useRef<T>(null)
  const cb = useRef(onStep)
  cb.current = onStep
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const box = scroller()
    let raf = 0
    let last = -1
    const read = () => {
      raf = 0
      const r = el.getBoundingClientRect()
      const v = box.getBoundingClientRect()
      const p = clamp((v.bottom - r.top) / (r.height + v.height))
      if (Math.abs(p - last) < 0.0005) return
      last = p
      el.style.setProperty('--p', p.toFixed(4))
      cb.current?.(p)
    }
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    read()
    box.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('resize', ask)
    return () => {
      box.removeEventListener('scroll', ask)
      window.removeEventListener('resize', ask)
      cancelAnimationFrame(raf)
    }
  }, [])
  return ref
}

/** True while the element is on screen: figures that run on their own sleep when you can't see them. */
export function useOnScreen<T extends HTMLElement>(margin = '0px') {
  const ref = useRef<T>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [margin])
  return [ref, on] as const
}

/** A chapter of the manual: its number, a headline with one accent word, a sentence on why it matters. */
export function Chapter({ id, n, title, lede, children }: { id: string; n: number; title: string; lede: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="manual-chapter" aria-labelledby={`${id}-title`}>
      <header className="chapter-head">
        <p className="chapter-no" aria-hidden="true">
          {String(n).padStart(2, '0')}
        </p>
        <div>
          <p className="label-mono">Chapter {n}</p>
          <h2 id={`${id}-title`} className="chapter-title">
            <Rise text={title} />
          </h2>
          <p className="chapter-lede">{lede}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

/**
 * One plate: a printed figure on paper, numbered like a workshop manual, with what it shows, the figure itself,
 * and its specifications, each traced to the file it comes from.
 */
export function Plate({
  no,
  title,
  children,
  caption,
  specs,
  wide = false,
  className,
}: {
  no: string
  title: string
  children: React.ReactNode
  caption?: React.ReactNode
  specs?: readonly Spec[]
  wide?: boolean
  className?: string
}) {
  return (
    <figure className={cn('mplate sheet', wide && 'mplate-wide', className)}>
      <div className="plate-bar">
        <span className="label-mono plate-no">Plate {no}</span>
        <span className="plate-title">{title}</span>
      </div>
      <div className="plate-figure">{children}</div>
      {(caption || specs) && (
        <figcaption className="plate-foot">
          {caption && <div className="plate-caption">{caption}</div>}
          {specs && <Specs items={specs} />}
        </figcaption>
      )}
    </figure>
  )
}

/** The specification table at the foot of a plate. A source opens the file on GitHub. */
export function Specs({ items }: { items: readonly Spec[] }) {
  return (
    <dl className="specs">
      {items.map((s) => (
        <div key={s.label} className="spec">
          <dt>{s.label}</dt>
          <dd>
            <span className="spec-value">{s.value}</span>
            {s.src && (
              <a className="spec-src" href={REPO + s.src} target="_blank" rel="noopener noreferrer" title={`Open ${s.src} on GitHub`}>
                {s.src}
              </a>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** A part number in a circle, as on an exploded drawing. */
export function PartNo({ n, className }: { n: number | string; className?: string }) {
  return <span className={cn('part-no', className)}>{n}</span>
}

/** One of the figure's controls: a pill you press, in the manual's ink. */
export function Knob({ on, onClick, children, className }: { on?: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" className={cn('knob', on && 'is-on', className)} aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}
