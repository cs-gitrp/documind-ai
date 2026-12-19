'use client'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ConnectorInfo } from '@/lib/api'
import { cn } from '@/lib/utils'
import { plural } from '@/lib/format'
import { LogoMark } from '@/components/shared/brand'
import { AppIcon } from './app-icon'

/** Apps that mostly bring things in stand on the left; apps you work or talk in stand on the right. */
const LEFT = new Set(['notion', 'drive', 'dropbox', 'web', 'extension', 'docs', 'gmail'])
const CORDS = ['oklch(0.62 0.17 38)', 'oklch(0.8 0.13 88)', 'oklch(0.55 0.09 255)', 'oklch(0.58 0.08 155)', 'oklch(0.76 0.04 80)']

type State = 'on' | 'builtin' | 'loose' | 'soon'
const stateOf = (c: ConnectorInfo): State => (c.connected ? 'on' : c.status === 'planned' ? 'soon' : c.status === 'builtin' ? 'builtin' : 'loose')
const WORD: Record<State, string> = { on: 'Connected', builtin: 'Built in', loose: 'Connect', soon: 'Coming' }
const RANK: Record<State, number> = { on: 0, builtin: 1, loose: 2, soon: 3 }

interface Cord {
  id: string
  state: State
  d: string
  /** where it would go if it were plugged in */
  full: string
  x: number
  y: number
  colour: string
}

/**
 * A switchboard. Every app has a socket and DocuMind has one for each of them: an app in use is plugged in by a
 * cord that carries things across, an app you could connect has its cord hanging loose.
 */
export function PatchBoard({ connectors, lit, onSelect }: { connectors: ConnectorInfo[]; lit: (c: ConnectorInfo) => boolean; onSelect: (id: string) => void }) {
  const sides = useMemo(() => {
    const by = (a: ConnectorInfo, b: ConnectorInfo) => RANK[stateOf(a)] - RANK[stateOf(b)]
    return { left: connectors.filter((c) => LEFT.has(c.id)).sort(by), right: connectors.filter((c) => !LEFT.has(c.id)).sort(by) }
  }, [connectors])
  const board = useRef<HTMLDivElement>(null)
  const hub = useRef<HTMLDivElement>(null)
  const jacks = useRef(new Map<string, HTMLElement>())
  const [cords, setCords] = useState<Cord[]>([])
  const [holes, setHoles] = useState<{ side: 'left' | 'right'; y: number }[]>([])
  const [hover, setHover] = useState<string | null>(null)
  const on = connectors.filter((c) => c.connected || c.status === 'builtin').length

  useLayoutEffect(() => {
    const el = board.current
    const h = hub.current
    if (!el || !h) return
    const measure = () => {
      const b = el.getBoundingClientRect()
      const box = h.getBoundingClientRect()
      const out: Cord[] = []
      const dots: typeof holes = []
      ;(['left', 'right'] as const).forEach((side) => {
        const list = sides[side]
        list.forEach((c, i) => {
          const state = stateOf(c)
          if (state === 'soon') return
          const j = jacks.current.get(c.id)?.getBoundingClientRect()
          if (!j || !j.width) return
          const dir = side === 'left' ? -1 : 1
          const hy = box.top - b.top + ((i + 1) / (list.length + 1)) * box.height
          const hx = (side === 'left' ? box.left : box.right) - b.left
          const ax = j.left + j.width / 2 - b.left
          const ay = j.top + j.height / 2 - b.top
          const dx = ax - hx
          dots.push({ side, y: ((i + 1) / (list.length + 1)) * 100 })
          const sag = 34
          const full = `M${hx} ${hy} C ${hx + dx * 0.42} ${hy + sag}, ${ax - dx * 0.42} ${ay + sag}, ${ax} ${ay}`
          // unplugged: it comes out of DocuMind and droops, the plug swinging at its end
          const [ex, ey] = [hx + dir * Math.min(58, Math.abs(dx) * 0.46), hy + 44]
          const loose = `M${hx} ${hy} C ${hx + dir * 26} ${hy + 2}, ${ex} ${hy + 4}, ${ex} ${ey}`
          out.push({ id: c.id, state, d: state === 'loose' ? loose : full, full, x: ex, y: ey, colour: CORDS[i % CORDS.length] })
        })
      })
      setCords(out)
      setHoles(dots)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [sides])

  const column = (side: 'left' | 'right') => (
    <ul className="relative z-[2]" aria-label={side === 'left' ? 'Where things come from' : 'Where you work'}>
      {sides[side].map((c, i) => {
        const s = stateOf(c)
        return (
          <li key={c.id} className="stagger-in border-b border-border last:border-0" style={{ ['--i' as string]: i }}>
            <button
              onClick={() => onSelect(c.id)}
              onMouseEnter={() => setHover(c.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(c.id)}
              onBlur={() => setHover(null)}
              data-state={s}
              className={cn('patch group text-left', side === 'right' && 'lg:flex-row-reverse lg:text-right', !lit(c) && 'opacity-15')}
            >
              <AppIcon id={c.id} className="transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-rotate-6 group-hover:scale-105" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-medium">{c.name}</span>
                <span className="line-clamp-1 text-[13px] text-muted-foreground">{c.summary}</span>
              </span>
              <span className={cn('shrink-0 text-[13px]', s === 'loose' || c.expired ? 'font-medium text-brand' : s === 'on' ? 'text-success' : 'text-muted-foreground')}>{c.expired ? 'Reconnect' : WORD[s]}</span>
              <span
                ref={(el) => {
                  if (el) jacks.current.set(c.id, el)
                }}
                className="jack hidden lg:block"
                aria-hidden="true"
              />
            </button>
          </li>
        )
      })}
    </ul>
  )

  return (
    <div ref={board} className="relative grid items-center gap-y-2 lg:grid-cols-[minmax(0,1fr)_clamp(20rem,30vw,27rem)_minmax(0,1fr)]">
      {column('left')}
      <div className="pointer-events-none relative hidden h-full items-center justify-center lg:flex">
        <div ref={hub} className="counter hub-plate relative z-[2] flex h-[78%] min-h-80 w-40 flex-col items-center justify-center gap-5 rounded-[34px] bg-background text-foreground">
          <span className="hub relative flex size-20 items-center justify-center rounded-[24px]">
            <LogoMark className="size-16" />
          </span>
          <span className="text-center text-[14px] leading-snug">
            {on ? plural(on, 'app') : 'Nothing'}
            <span className="block text-muted-foreground">plugged in</span>
          </span>
          {holes.map((x, i) => (
            <span key={i} className="jack absolute" style={{ top: `${x.y}%`, [x.side]: 0, translate: x.side === 'left' ? '-50% -50%' : '50% -50%' }} />
          ))}
        </div>
      </div>
      {column('right')}

      <svg className="pointer-events-none absolute inset-0 z-[3] hidden size-full overflow-visible lg:block" aria-hidden="true">
        {cords.map((c, i) => {
          const c2 = connectors.find((x) => x.id === c.id)
          const faded = (hover && hover !== c.id) || (c2 && !lit(c2))
          const reaching = hover === c.id && c.state === 'loose'
          const d = reaching ? c.full : c.d
          return (
            <g key={c.id} className="transition-opacity duration-300" opacity={faded ? 0.25 : 1}>
              <path d={d} style={{ d: `path("${d}")` } as React.CSSProperties} className="cord cord-shadow" />
              <path d={d} style={{ d: `path("${d}")`, stroke: c.colour } as React.CSSProperties} className={cn('cord', c.state === 'builtin' && 'cord-thin')} />
              {c.state !== 'loose' && <path d={c.d} pathLength={100} className="cord-flow flow-dash" style={{ animationDelay: `${-0.7 * i}s` }} />}
              {c.state === 'loose' && !reaching && (
                <g className="plug" style={{ transformOrigin: `${c.x}px ${c.y - 40}px`, animationDelay: `${-0.6 * i}s` }}>
                  <rect x={c.x - 6} y={c.y - 2} width="12" height="18" rx="3" fill={c.colour} />
                  <rect x={c.x - 2.5} y={c.y + 16} width="5" height="11" rx="1.5" className="fill-muted-foreground" />
                </g>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
