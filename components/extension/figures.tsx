'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useReveal } from '@/lib/motion'
import { cn } from '@/lib/utils'

/** What it reads: a page, a PDF and a video, pegged on the cord. Brush past and they swing. */
export function Pegged() {
  const ref = useReveal<HTMLDivElement>()
  const [push, setPush] = useState<Record<number, number>>({})
  return (
    <div ref={ref} className="pegged reveal" aria-hidden="true">
      <svg viewBox="0 0 420 60" preserveAspectRatio="none"><path className="pegged-shade" d="M0 8 C 110 52, 310 52, 420 8" /><path className="pegged-line" d="M0 8 C 110 52, 310 52, 420 8" /></svg>
      {['page', 'pdf', 'video'].map((k, i) => (
        <span key={k} className="pegged-at" data-k={k} onPointerEnter={() => setPush((p) => ({ ...p, [i]: (p[i] ?? 0) + 1 }))}>
          <span key={push[i] ?? 0} className={cn('pegged-sheet', push[i] && 'is-pushed')}>
            <b />
            {k === 'video' ? <em /> : <><i /><i /><i /><i /><i /></>}
            {k === 'pdf' && <s>PDF</s>}
          </span>
        </span>
      ))}
    </div>
  )
}

/** A number and its line: the thread runs to it and the line lights, again and again down the sheet. */
export function Threaded() {
  const ref = useReveal<HTMLDivElement>()
  return (
    <div ref={ref} className="threaded reveal" aria-hidden="true">
      <span className="threaded-n">2</span>
      <svg viewBox="0 0 420 220" preserveAspectRatio="none"><path pathLength={1} d="M42 28 C 130 28, 70 108, 168 108" /></svg>
      <span className="threaded-sheet">
        {Array.from({ length: 9 }, (_, i) => <i key={i} data-hit={i === 4 || i === 5 || undefined} style={{ width: `${[58, 100, 94, 88, 100, 72, 96, 100, 64][i]}%` }} />)}
      </span>
    </div>
  )
}

const ACTS = ['Give me the main points', 'Explain it simply']

/** The real tile, loose on this page: drag it anywhere in its patch; press it or point at it for its quick actions. */
export function Tile({ onAct }: { onAct: (i: number) => void }) {
  const patch = useRef<HTMLDivElement>(null)
  const tile = useRef<HTMLDivElement>(null)
  const at = useRef({ x: 0, y: 0 })
  const grip = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const [held, setHeld] = useState(false)
  const [left, setLeft] = useState(false)

  const put = useCallback((x: number, y: number) => {
    const p = patch.current
    const t = tile.current
    if (!p || !t) return
    const w = p.clientWidth - t.offsetWidth - 12
    const h = p.clientHeight - t.offsetHeight - 12
    at.current = { x: Math.max(12, Math.min(w, x)), y: Math.max(112, Math.min(h, y)) }
    t.style.transform = `translate(${at.current.x}px, ${at.current.y}px)`
    setLeft(at.current.x < p.clientWidth / 2 - 30)
  }, [])
  useEffect(() => {
    const p = patch.current
    if (!p) return
    const ro = new ResizeObserver(() => put(at.current.x || p.clientWidth * 0.62, at.current.y || p.clientHeight * 0.66))
    ro.observe(p)
    return () => ro.disconnect()
  }, [put])

  return (
    <div ref={patch} className="tile-patch">
      <p className="tile-words" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ width: `${[46, 92, 100, 84, 96, 78, 40][i]}%` }} />)}</p>
      <div ref={tile} className="tile-wrap" data-open={open || undefined} data-held={held || undefined} data-left={left || undefined} onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && !grip.current && setOpen(false)}>
        <div className="tile-string" role="group" aria-label="Quick actions" inert={!open}>
          <span className="tile-cord" />
          {ACTS.map((a, i) => <button key={a} type="button" onClick={() => onAct(i)} style={{ ['--i' as string]: ACTS.length - i }}><span>{a}</span></button>)}
        </div>
        <button
          type="button"
          className="tile"
          aria-label="The floating tile: press for quick actions, or move it with the arrow keys"
          aria-expanded={open}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            grip.current = { x: e.clientX - at.current.x, y: e.clientY - at.current.y, moved: false }
            setHeld(true)
          }}
          onPointerMove={(e) => {
            const g = grip.current
            if (!g) return
            const x = e.clientX - g.x
            const y = e.clientY - g.y
            if (!g.moved && Math.hypot(x - at.current.x, y - at.current.y) < 5) return
            g.moved = true
            setOpen(false)
            put(x, y)
          }}
          onPointerUp={(e) => {
            const g = grip.current
            grip.current = null
            setHeld(false)
            if (g && !g.moved) setOpen(e.pointerType === 'mouse' ? true : !open)
          }}
          onPointerCancel={() => {
            grip.current = null
            setHeld(false)
          }}
          onKeyDown={(e) => {
            const d = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, number[]>)[e.key]
            if (d) {
              e.preventDefault()
              put(at.current.x + d[0], at.current.y + d[1])
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              setOpen((o) => !o)
            } else if (e.key === 'Escape') setOpen(false)
          }}
        >
          <svg viewBox="3.5 3.5 21 21" aria-hidden="true">
            <rect x="7" y="7.5" width="11" height="2" rx="1" fill="#f2eee7" opacity=".55" />
            <g className="tile-stroke"><rect x="6" y="12.6" width="16" height="4.2" rx="1.4" fill="#e2552b" /><rect x="7" y="13.6" width="13" height="2" rx="1" fill="#faf7f0" /></g>
            <rect x="7" y="19.5" width="8" height="2" rx="1" fill="#f2eee7" opacity=".55" />
          </svg>
          <span className="tile-dots" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
        </button>
      </div>
    </div>
  )
}
