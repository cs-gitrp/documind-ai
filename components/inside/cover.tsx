'use client'

import { useRef } from 'react'
import { ArrowDown } from 'lucide-react'
import { Rise } from '@/components/shared/rise'
import { usePrefersReducedMotion } from '@/lib/motion'
import { CHAPTERS, COUNTS, PARTS } from './facts'
import { PartNo, useTravel } from './kit'

// the drawing, in its own units: six slabs, drawn in isometric, that come apart as you scroll
const W = 440
const D = 220
const CX = 260
const TOP = 24
const CLOSED = 30
const SPREAD = 66
const H = TOP + (PARTS.length - 1) * (CLOSED + SPREAD) + D + 40
const SINK = ((PARTS.length - 1) * SPREAD) / 2 // closed, the stack sits in the middle of the drawing

/** a point on a slab's top face: u runs to the right edge, v to the left */
const at = (u: number, v: number, y: number) => `${CX + (u - v) * (W / 2)},${y + (u + v) * (D / 2)}`
const face = (u0: number, v0: number, u1: number, v1: number, y: number) => [at(u0, v0, y), at(u1, v0, y), at(u1, v1, y), at(u0, v1, y)].join(' ')

// what sits on each slab: little chips, and the one the question passes through (highlighted)
const CHIPS: [number, number][][] = [
  [[0.18, 0.2], [0.55, 0.2], [0.18, 0.58], [0.55, 0.58]],
  [[0.2, 0.25], [0.45, 0.25], [0.7, 0.25], [0.2, 0.6], [0.45, 0.6], [0.7, 0.6]],
  [[0.12, 0.14], [0.34, 0.14], [0.56, 0.14], [0.78, 0.14], [0.12, 0.42], [0.34, 0.42], [0.56, 0.42], [0.78, 0.42], [0.12, 0.7], [0.34, 0.7], [0.56, 0.7], [0.78, 0.7]],
  [[0.2, 0.2], [0.5, 0.2], [0.2, 0.55], [0.5, 0.55], [0.75, 0.38]],
  [[0.16, 0.18], [0.5, 0.18], [0.16, 0.55], [0.5, 0.55]],
  [[0.25, 0.3], [0.55, 0.3], [0.4, 0.62]],
]
const PATH: [number, number] = [0.42, 0.42] // the question goes straight down through every layer
const CHIP = 0.16

/**
 * The cover: DocuMind as an exploded drawing. Closed, it's one block; as you scroll the six layers lift apart,
 * each with its part number and what's in it, and the path one question takes is drawn down through them all.
 */
export function Cover() {
  const reduced = usePrefersReducedMotion()
  const stage = useRef<HTMLDivElement>(null)
  const ref = useTravel<HTMLElement>((p) => {
    // closed while the cover fills the view; fully apart by the time you've scrolled half a screen
    const open = reduced ? 1 : Math.min(1, Math.max(0, (p - 0.36) / 0.2))
    stage.current?.style.setProperty('--open', open.toFixed(4))
  })

  return (
    <header ref={ref} className="mcover">
      <div className="mcover-stick">
        <div className="mcover-words">
          <p className="label-mono">The workshop manual</p>
          <h1 className="mcover-title">
            <Rise text={'How DocuMind *works*,\ninside.'} />
          </h1>
          <p className="mcover-lede">
            Every part of the machine, taken apart and drawn: how a question is read, searched, checked and answered, and what keeps it running for free. Each figure works. Each number is measured, and links to the code it came from.
          </p>
          <dl className="mcover-counts">
            {COUNTS.map((c) => (
              <div key={c.label}>
                <dt>{c.label}</dt>
                <dd>{c.value}</dd>
              </div>
            ))}
          </dl>
          <a href="#claim-title" className="mcover-down">
            <ArrowDown /> Start reading
          </a>
        </div>

        <div ref={stage} className="exploded" style={{ ['--open' as string]: reduced ? 1 : 0 }}>
          <svg viewBox={`0 0 520 ${H}`} className="exploded-svg" role="img" aria-label="DocuMind drawn as six layers taken apart: where you ask, the API, the services, its own models, memory, and the language models">
            {/* drawn bottom layer first, so each layer above lies on top of the one below */}
            {[...PARTS].reverse().map((part) => {
              const i = part.n - 1
              const y = TOP + i * CLOSED
              return (
                <g key={part.n} className="slab" style={{ ['--i' as string]: i, ['--sink' as string]: `${SINK}px`, ['--spread' as string]: `${SPREAD}px` }}>
                  {/* the slab: two sides, then the top */}
                  <polygon className="slab-side-l" points={[at(0, 1, y), at(1, 1, y), at(1, 1, y + 14), at(0, 1, y + 14)].join(' ')} />
                  <polygon className="slab-side-r" points={[at(1, 0, y), at(1, 1, y), at(1, 1, y + 14), at(1, 0, y + 14)].join(' ')} />
                  <polygon className="slab-top" points={face(0, 0, 1, 1, y)} />
                  {CHIPS[i].map(([u, v], j) => (
                    <polygon key={j} className="chip" points={face(u, v, u + CHIP, v + CHIP, y)} />
                  ))}
                  <polygon className="chip chip-path" points={face(PATH[0], PATH[1], PATH[0] + CHIP, PATH[1] + CHIP, y)} />
                  {/* the leader line to its label */}
                  <line className="leader" x1={CX + W / 2} y1={y + D / 2} x2={516} y2={y + D / 2} />
                  <circle className="leader-dot" cx={CX + W / 2} cy={y + D / 2} r="3" />
                </g>
              )
            })}
            {/* the question's path, pinned down through every layer as they separate */}
            <line className="exploded-path" x1={CX} y1={TOP + D / 2} x2={CX} y2={TOP + (PARTS.length - 1) * (CLOSED + SPREAD) + D / 2} pathLength={1} style={{ transform: `translateY(calc((1 - var(--open)) * ${SINK}px))` }} />
          </svg>
          <ol className="exploded-labels">
            {PARTS.map((part, i) => (
              <li
                key={part.n}
                className="exploded-label"
                style={{ ['--i' as string]: i, ['--y' as string]: ((TOP + i * CLOSED + D / 2) / H) * 100, ['--dy' as string]: (SPREAD / H) * 100, ['--sinky' as string]: (SINK / H) * 100 }}
              >
                <PartNo n={part.n} />
                <span>
                  <strong>{part.name}</strong>
                  <span className="exploded-parts">{part.parts}</span>
                  <span className="exploded-at">{part.at}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

    </header>
  )
}

/** The contents page, Linear-handbook style: chapter, dotted leader, number. */
export function Contents() {
  return (
  <nav id="contents" className="mcontents" aria-label="Contents">
    <p className="label-mono">Contents</p>
    <ol>
      {CHAPTERS.map((c) => (
        <li key={c.id}>
          <a href={`#${c.id}`}>
            <span>{c.title}</span>
            <span className="mcontents-dots" aria-hidden="true" />
            <span className="mcontents-no">{String(c.n).padStart(2, '0')}</span>
          </a>
        </li>
      ))}
    </ol>
  </nav>
  )
}
