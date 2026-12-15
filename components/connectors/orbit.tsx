'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ConnectorInfo } from '@/lib/api'
import { cn } from '@/lib/utils'
import { usePrefersReducedMotion } from '@/lib/motion'
import { LogoMark } from '@/components/shared/brand'
import { AppIcon } from './app-icon'

type Placed = { c: ConnectorInfo; ring: 0 | 1; base: number }

/**
 * DocuMind at the centre, apps floating on two slow rings: what you can use now on the inner ring, what's
 * coming on the outer one. Connected apps get a glowing line that carries data to the centre.
 * Positions are written straight to the DOM each frame (no re-render), and the motion stops on hover,
 * when the page is hidden, and for people who prefer reduced motion.
 */
export function Orbit({ connectors, onSelect }: { connectors: ConnectorInfo[]; onSelect: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const tiles = useRef<(HTMLButtonElement | null)[]>([])
  const lines = useRef<(SVGLineElement | null)[]>([])
  const rings = useRef<(SVGEllipseElement | null)[]>([])
  const paused = useRef(false)
  const reduced = usePrefersReducedMotion()
  const [hover, setHover] = useState<string | null>(null)
  const [size, setSize] = useState({ w: 900, h: 420 })

  const placed: Placed[] = useMemo(() => {
    const inner = connectors.filter((c) => c.status !== 'planned')
    const outer = connectors.filter((c) => c.status === 'planned')
    return [
      ...inner.map((c, i) => ({ c, ring: 0 as const, base: (i / Math.max(1, inner.length)) * Math.PI * 2 - Math.PI / 2 })),
      ...outer.map((c, i) => ({ c, ring: 1 as const, base: (i / Math.max(1, outer.length)) * Math.PI * 2 - Math.PI / 3 })),
    ]
  }, [connectors])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const { w, h } = size
    const narrow = w < 560
    const cx = w / 2
    const cy = h / 2
    const radii = [
      { rx: w * (narrow ? 0.3 : 0.25), ry: h * (narrow ? 0.27 : 0.3) },
      { rx: w * (narrow ? 0.42 : 0.43), ry: h * (narrow ? 0.4 : 0.43) },
    ]
    rings.current.forEach((r, i) => {
      if (!r) return
      r.setAttribute('cx', String(cx))
      r.setAttribute('cy', String(cy))
      r.setAttribute('rx', String(radii[i].rx))
      r.setAttribute('ry', String(radii[i].ry))
    })
    let raf = 0
    let last = performance.now()
    let spin = 0
    const frame = (t: number) => {
      const dt = Math.min(64, t - last)
      last = t
      if (!paused.current && !reduced && !document.hidden) spin += dt
      placed.forEach((p, i) => {
        const a = p.base + spin * (p.ring === 0 ? 0.00005 : -0.000032)
        const { rx, ry } = radii[p.ring]
        const x = cx + rx * Math.cos(a)
        const y = cy + ry * Math.sin(a)
        const depth = (Math.sin(a) + 1) / 2                       // 0 at the back (top), 1 at the front
        const scale = (p.ring === 0 ? 0.92 : 0.78) + depth * 0.16
        const tile = tiles.current[i]
        if (tile) {
          tile.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`
          tile.style.zIndex = String(10 + Math.round(depth * 20))
          tile.style.opacity = String(p.ring === 1 ? 0.55 + depth * 0.35 : 0.85 + depth * 0.15)
        }
        const line = lines.current[i]
        if (line) {
          line.setAttribute('x1', String(cx))
          line.setAttribute('y1', String(cy))
          line.setAttribute('x2', String(x))
          line.setAttribute('y2', String(y))
        }
      })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [placed, size, reduced])

  const connectedCount = connectors.filter((c) => c.connected).length
  return (
    <div
      ref={box}
      className="orbit-space relative h-[clamp(320px,44vw,460px)] overflow-hidden rounded-3xl border border-border"
      onPointerLeave={() => {
        paused.current = false
        setHover(null)
      }}
    >
      <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        <defs>
          <radialGradient id="orbit-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={size.w / 2} cy={size.h / 2} r={Math.min(size.w, size.h) * 0.34} fill="url(#orbit-core)" />
        {[0, 1].map((i) => (
          <ellipse
            key={i}
            ref={(el) => {
              rings.current[i] = el
            }}
            fill="none"
            stroke="currentColor"
            className="text-border"
            strokeWidth={1}
            strokeDasharray={i === 1 ? '2 6' : undefined}
          />
        ))}
        {placed.map((p, i) =>
          p.c.status === 'planned' ? null : (
            <line
              key={p.c.id}
              ref={(el) => {
                lines.current[i] = el
              }}
              className={cn(p.c.connected ? 'orbit-flow text-brand' : 'text-muted-foreground/35')}
              stroke="currentColor"
              strokeWidth={p.c.connected ? 2 : 1}
              strokeDasharray={p.c.connected ? '3 7' : '2 6'}
              strokeLinecap="round"
              opacity={hover && hover !== p.c.id ? 0.35 : 1}
            />
          ),
        )}
      </svg>

      <div className="absolute left-1/2 top-1/2 z-40 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
        <span className="orbit-core relative flex size-20 items-center justify-center rounded-full border border-border bg-card shadow-raised">
          <LogoMark className="size-9" />
        </span>
        <span className="rounded-full border border-border bg-card/90 px-2.5 py-0.5 text-xs font-medium shadow-soft backdrop-blur">
          {connectedCount ? `${connectedCount} connected` : 'DocuMind'}
        </span>
      </div>

      {placed.map((p, i) => (
        <button
          key={p.c.id}
          ref={(el) => {
            tiles.current[i] = el
          }}
          type="button"
          onClick={() => onSelect(p.c.id)}
          onPointerEnter={() => {
            paused.current = true
            setHover(p.c.id)
          }}
          onFocus={() => {
            paused.current = true
            setHover(p.c.id)
          }}
          onBlur={() => {
            paused.current = false
            setHover(null)
          }}
          className="group absolute left-0 top-0 rounded-2xl outline-none will-change-transform focus-visible:ring-2 focus-visible:ring-brand"
          aria-label={`${p.c.name}: ${p.c.connected ? 'connected' : p.c.status === 'planned' ? 'coming' : p.c.status === 'connect' ? 'ready to connect' : 'in DocuMind'}`}
        >
          <span className="relative block">
            <AppIcon id={p.c.id} size={size.w < 560 ? 'sm' : 'md'} className={cn('transition-shadow group-hover:shadow-raised', p.c.connected && 'ring-2 ring-brand/60')} />
            {p.c.connected && <span className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-card bg-success" />}
            {p.c.status === 'connect' && !p.c.connected && (
              <span className="absolute -right-1 -top-1 size-3 animate-pulse rounded-full border-2 border-card bg-brand" />
            )}
          </span>
          <span
            className={cn(
              'pointer-events-none absolute left-1/2 top-full mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs font-medium text-popover-foreground shadow-float transition-[opacity,transform] duration-150',
              hover === p.c.id ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0',
            )}
          >
            {p.c.name}
            <span className="ml-1.5 text-muted-foreground">
              {p.c.connected ? 'Connected' : p.c.status === 'planned' ? 'Coming' : p.c.status === 'connect' ? 'Connect' : 'In DocuMind'}
            </span>
          </span>
        </button>
      ))}

      <p className="pointer-events-none absolute right-3 top-3 hidden rounded-lg bg-card/80 px-2.5 py-1.5 text-[11px] text-muted-foreground backdrop-blur sm:block">
        Hover an app to pause · click to open
      </p>
      <div className="pointer-events-none absolute bottom-3 left-3 hidden flex-wrap gap-x-3 gap-y-1 rounded-lg bg-card/80 px-2.5 py-1.5 text-[11px] text-muted-foreground backdrop-blur sm:flex">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-brand" /> Connected</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" /> Ready to connect</span>
        <span className="flex items-center gap-1.5"><span className="h-px w-4 border-t border-dashed border-muted-foreground" /> Coming</span>
      </div>
    </div>
  )
}
