'use client'

/**
 * Visuals 2: a diagram answer (a "scene"), drawn from the checked structure the server sends: groups of
 * components and the links between them, as layers, columns, a tree or a mind map.
 *
 * The boxes are laid out with plain HTML (so text wraps and reads like the rest of the app); then every box is
 * measured and the arrows are drawn over them in SVG. Arrows between layers that aren't next to each other go
 * round the side instead of through the layer in between. Every box and every arrow label cites its passages:
 * clicking one opens it in the evidence panel. Hovering a box lights up its connections.
 */

import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { SceneGroup, SceneLayout, Source, VisualAnswer } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Chips, type Cite } from './visual-answer'

type Scene = Extract<VisualAnswer, { kind: 'diagram' }>
type Box = SceneGroup['boxes'][number]
type Rect = { l: number; t: number; r: number; b: number; cx: number; cy: number }
type Route = 'auto' | 'h' | 'elbow' | 'elbowR' | 'left' | 'right'
interface Edge {
  key: string
  from: string
  to: string
  route: Route
  label?: string
  says?: string
  cites?: number[]
  /** layers only: no stated link between two neighbouring layers, so a faint dashed arrow shows their order */
  implied?: boolean
}

/** One hue per group, in order; the tones (light and dark) come from globals.css (.scene-group). */
const HUES = [285, 160, 70, 25, 245, 335]

const NARROW = 560 // below this width a mind map is drawn as a tree

export function SceneView({ v, sources, onCite }: { v: Scene; sources: Source[]; onCite?: Cite }) {
  const root = useRef<HTMLDivElement>(null)
  const [geo, setGeo] = useState<{ w: number; h: number; rects: Record<string, Rect> } | null>(null)
  const [hot, setHot] = useState<string | null>(null)
  const marker = useId().replace(/:/g, '')

  const width = geo?.w ?? 720
  const narrow = width < NARROW
  // a phone: a mind map becomes a tree, and a tree becomes an indented outline (nothing spills off the side)
  const layout: SceneLayout = v.layout === 'mindmap' && narrow ? 'tree' : v.layout
  const outline = layout === 'tree' && narrow
  const groupOf = useMemo(() => {
    const m: Record<string, string> = {}
    v.groups.forEach((g) => g.boxes.forEach((b) => (m[b.id] = g.id)))
    return m
  }, [v.groups])
  const groupIndex = useMemo(() => Object.fromEntries(v.groups.map((g, i) => [g.id, i])), [v.groups])
  const hueOf = (gid: string) => HUES[(groupIndex[gid] ?? 0) % HUES.length]

  // Which arrows to draw: the hierarchy for trees and mind maps; the stated links for layers and columns.
  const edges: Edge[] = useMemo(() => {
    if (layout === 'tree' || layout === 'mindmap') {
      // a one-group tree draws its members as a row of children; otherwise each group's members hang off a rail
      const child: Route = layout === 'tree' && !outline ? (v.groups.length === 1 ? 'auto' : 'elbow') : 'elbow'
      const top: Route = outline ? 'elbow' : layout === 'tree' ? 'auto' : 'h'
      return v.groups.flatMap((g, i) => [
        { key: `root-${g.id}`, from: 'root', to: g.id, route: top },
        ...g.boxes.map((b) => ({ key: `${g.id}-${b.id}`, from: g.id, to: b.id, route: layout === 'mindmap' && i % 2 === 1 ? ('elbowR' as Route) : child })),
      ])
    }
    const stated: Edge[] = v.links.map((l, i) => {
      const ga = groupOf[l.from] ?? l.from
      const gb = groupOf[l.to] ?? l.to
      const gap = (groupIndex[gb] ?? 0) - (groupIndex[ga] ?? 0)
      let route: Route = layout === 'columns' && ga !== gb ? 'h' : 'auto'
      if (layout === 'layers' && Math.abs(gap) > 1) route = gap > 0 ? 'left' : 'right' // skip a layer: go round it
      return { key: `l${i}`, from: l.from, to: l.to, route, label: l.label, says: l.says, cites: l.cites }
    })
    if (layout !== 'layers') return stated
    const joined = new Set(v.links.map((l) => [groupOf[l.from] ?? l.from, groupOf[l.to] ?? l.to].sort().join('|')))
    const order: Edge[] = v.groups.slice(1).flatMap((g, i) => {
      const prev = v.groups[i].id
      return joined.has([prev, g.id].sort().join('|')) ? [] : [{ key: `o${i}`, from: prev, to: g.id, route: 'auto' as Route, implied: true }]
    })
    return [...stated, ...order]
  }, [layout, outline, v.groups, v.links, groupOf, groupIndex])

  /** Layers: a label between two layers sits in the gap between them, not on top of either. */
  const labelAt = (e: Edge, p: NonNullable<ReturnType<typeof path>>) => {
    if (layout !== 'layers' || !geo || e.route !== 'auto' || p.anchor !== 'side') return { x: p.lx, y: p.ly }
    const a = geo.rects[groupOf[e.from] ?? e.from]
    const b = geo.rects[groupOf[e.to] ?? e.to]
    if (!a || !b || a === b) return { x: p.lx, y: p.ly }
    return { x: p.lx, y: b.t >= a.b ? (a.b + b.t) / 2 : (b.b + a.t) / 2 }
  }

  const measure = useCallback(() => {
    const el = root.current
    if (!el) return
    const o = el.getBoundingClientRect()
    const rects: Record<string, Rect> = {}
    el.querySelectorAll<HTMLElement>('[data-scene-id]').forEach((n) => {
      const r = n.getBoundingClientRect()
      const l = r.left - o.left
      const t = r.top - o.top
      rects[n.dataset.sceneId!] = { l, t, r: l + r.width, b: t + r.height, cx: l + r.width / 2, cy: t + r.height / 2 }
    })
    setGeo({ w: o.width, h: o.height, rects })
  }, [])

  useLayoutEffect(() => {
    measure()
    const el = root.current
    if (!el) return
    const ro = new ResizeObserver(() => measure())
    ro.observe(el)
    document.fonts?.ready.then(measure).catch(() => {})
    return () => ro.disconnect()
  }, [measure, layout, v])

  // Hovering a box or group: it, what it links to, and those links stay bright; the rest dims.
  const lit = useMemo(() => {
    if (!hot) return null
    const ids = new Set([hot])
    edges.forEach((e) => {
      if (e.from === hot || e.to === hot) {
        ids.add(e.from)
        ids.add(e.to)
      }
    })
    return ids
  }, [hot, edges])
  const dim = (id: string) => !!lit && lit.size > 1 && !lit.has(id) && !lit.has(groupOf[id] ?? '')
  // boxes (not groups) an arrow must not cross
  const boxRects = useMemo(
    () => (geo ? v.groups.flatMap((g) => g.boxes.map((b) => geo.rects[b.id])).filter(Boolean) : []),
    [geo, v],
  )
  // UI pass: boxes arrive in reading order and arrows draw after them (globals.css .scene-box / .scene-edge-draw)
  const order = useMemo(() => {
    const m: Record<string, number> = {}
    v.groups.flatMap((g) => g.boxes).forEach((b, i) => (m[b.id] = i))
    return m
  }, [v])

  const boxView = (b: Box, gid: string, className?: string) => (
    <div
      key={b.id}
      data-scene-id={b.id}
      role="button"
      tabIndex={0}
      onMouseEnter={() => setHot(b.id)}
      onMouseLeave={() => setHot(null)}
      onFocus={() => setHot(b.id)}
      onBlur={() => setHot(null)}
      onClick={() => b.cites[0] && onCite?.(b.cites[0])}
      onKeyDown={(e) => e.key === 'Enter' && b.cites[0] && onCite?.(b.cites[0])}
      title={b.support === 'partial' ? 'Partly supported by the passage it cites' : 'Open the passage this comes from'}
      style={{ ['--h' as string]: hueOf(gid), ['--i' as string]: order[b.id] ?? 0 }}
      className={cn(
        'scene-box relative cursor-pointer rounded-lg px-2.5 py-2 text-center transition-[opacity,box-shadow,transform] duration-150 hover:-translate-y-px focus-visible:outline-2',
        b.support === 'partial' && 'border-dashed',
        dim(b.id) && 'opacity-40',
        lit?.has(b.id) && 'scene-box-lit',
        className,
      )}
    >
      <p className="text-[13px] font-semibold leading-snug">{b.title}</p>
      {b.detail && <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">{b.detail}</p>}
      <span className="mt-1 flex justify-center [&>span]:ml-0">
        <Chips cites={b.cites} sources={sources} onCite={onCite} />
      </span>
    </div>
  )

  const groupTitle = (g: SceneGroup, className?: string) => (
    <p
      data-scene-id={layout === 'tree' || layout === 'mindmap' ? g.id : undefined}
      onMouseEnter={() => setHot(g.id)}
      onMouseLeave={() => setHot(null)}
      className={cn('scene-group-title text-[13px] font-semibold tracking-tight', className)}
    >
      {g.title}
    </p>
  )

  let body: React.ReactNode
  if (layout === 'layers') {
    const inner = new Set(v.links.filter((l) => groupOf[l.from] && groupOf[l.from] === groupOf[l.to]).map((l) => groupOf[l.from]))
    body = (
      <div className="flex flex-col gap-12 px-5">
        {v.groups.map((g) => (
          <section key={g.id} data-scene-id={g.id} style={{ ['--h' as string]: hueOf(g.id) }} className={cn('scene-group rounded-xl px-3 pb-3 pt-2.5', dim(g.id) && 'opacity-60')}>
            {groupTitle(g, 'mb-2 text-left')}
            <div className={cn('flex flex-wrap justify-center', inner.has(g.id) ? 'gap-x-8 gap-y-3' : 'gap-3')}>
              {g.boxes.map((b) => boxView(b, g.id, 'min-w-[112px] max-w-[190px] flex-1'))}
            </div>
          </section>
        ))}
      </div>
    )
  } else if (layout === 'columns') {
    body = (
      <div className="grid gap-x-10 gap-y-6" style={{ gridTemplateColumns: `repeat(${narrow ? Math.min(v.groups.length, 2) : v.groups.length}, minmax(140px, 1fr))` }}>
        {v.groups.map((g) => (
          <section key={g.id} data-scene-id={g.id} style={{ ['--h' as string]: hueOf(g.id) }} className="scene-group rounded-xl p-2.5">
            {groupTitle(g, 'mb-2.5 text-center')}
            <div className="flex flex-col gap-2">{g.boxes.map((b) => boxView(b, g.id))}</div>
          </section>
        ))}
      </div>
    )
  } else if (outline) {
    body = (
      <div className="flex flex-col items-start">
        <div data-scene-id="root" className="scene-root rounded-xl px-4 py-2 text-[14px] font-semibold">
          {v.title}
        </div>
        <div className="mt-4 flex w-full flex-col gap-4 pl-7">
          {v.groups.map((g) => (
            <div key={g.id} style={{ ['--h' as string]: hueOf(g.id) }} className="flex flex-col items-start">
              {groupTitle(g, 'scene-group scene-pill rounded-lg px-3 py-1.5')}
              <div className="mt-2.5 flex w-full flex-col gap-2 pl-7">{g.boxes.map((b) => boxView(b, g.id, 'text-left [&>span]:justify-start'))}</div>
            </div>
          ))}
        </div>
      </div>
    )
  } else if (layout === 'tree') {
    body = (
      <div className="flex flex-col items-center">
        <div data-scene-id="root" className="scene-root rounded-xl px-4 py-2 text-center text-[14px] font-semibold">
          {v.title}
        </div>
        <div className="mt-10 grid w-full justify-center gap-x-4" style={{ gridTemplateColumns: `repeat(${v.groups.length}, minmax(124px, 250px))` }}>
          {v.groups.map((g) => (
            <div key={g.id} style={{ ['--h' as string]: hueOf(g.id) }} className="flex flex-col items-start">
              {groupTitle(g, 'scene-group scene-pill self-center rounded-lg px-3 py-1.5 text-center')}
              {v.groups.length === 1 ? null : (
                <div className="mt-3 flex w-full flex-col gap-2 pl-6">{g.boxes.map((b) => boxView(b, g.id, 'text-left [&>span]:justify-start'))}</div>
              )}
            </div>
          ))}
        </div>
        {v.groups.length === 1 && (
          <div style={{ ['--h' as string]: hueOf(v.groups[0].id) }} className="mt-9 flex w-full flex-wrap justify-center gap-3">
            {v.groups[0].boxes.map((b) => boxView(b, v.groups[0].id, 'min-w-[120px] max-w-[180px] flex-1'))}
          </div>
        )}
      </div>
    )
  } else {
    const sides = [v.groups.filter((_, i) => i % 2 === 1), v.groups.filter((_, i) => i % 2 === 0)]
    const side = (groups: SceneGroup[], left: boolean) => (
      <div className="flex flex-col justify-center gap-6">
        {groups.map((g) => (
          <div key={g.id} style={{ ['--h' as string]: hueOf(g.id) }} className={cn('flex flex-col', left ? 'items-end' : 'items-start')}>
            {groupTitle(g, 'scene-group scene-pill rounded-full px-3 py-1.5 text-center')}
            <div className={cn('mt-2.5 flex w-full flex-col gap-2', left ? 'pr-6' : 'pl-6')}>
              {g.boxes.map((b) => boxView(b, g.id, left ? 'text-right [&>span]:justify-end' : 'text-left [&>span]:justify-start'))}
            </div>
          </div>
        ))}
      </div>
    )
    body = (
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-8">
        {side(sides[0], true)}
        <div data-scene-id="root" className="scene-root max-w-40 rounded-full px-4 py-3 text-center text-[14px] font-semibold">
          {v.title}
        </div>
        {side(sides[1], false)}
      </div>
    )
  }

  const crossLinks = (layout === 'tree' || layout === 'mindmap') && v.links.length > 0
  const names = useMemo(
    () => Object.fromEntries([...v.groups.map((g) => [g.id, g.title]), ...v.groups.flatMap((g) => g.boxes.map((b) => [b.id, b.title]))]),
    [v.groups],
  )

  return (
    <div className="overflow-x-auto">
      <div ref={root} data-scene-root className="relative min-w-fit py-2" onMouseLeave={() => setHot(null)}>
        {body}
        {geo && (
          <svg className="pointer-events-none absolute inset-0 overflow-visible" width={geo.w} height={geo.h} aria-hidden="true">
            <defs>
              <marker id={`${marker}-a`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,1 L10,5 L0,9 z" className="scene-arrowhead" />
              </marker>
              <marker id={`${marker}-b`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,1 L10,5 L0,9 z" className="scene-arrowhead-lit" />
              </marker>
            </defs>
            {edges.map((e) => {
              const p = path(geo.rects[e.from], geo.rects[e.to], e.route, geo.w, boxRects)
              if (!p) return null
              const on = lit?.has(e.from) && lit?.has(e.to) && (e.from === hot || e.to === hot)
              const hierarchy = layout === 'tree' || layout === 'mindmap'
              return (
                <path
                  key={e.key}
                  d={p.d}
                  strokeDasharray={e.implied ? '3 4' : undefined}
                  // drawn along its length once (implied links keep their dashes and simply appear)
                  pathLength={e.implied ? undefined : 1}
                  style={{ ['--i' as string]: Math.max(order[e.from] ?? 0, order[e.to] ?? 0) }}
                  className={cn('scene-edge fill-none transition-opacity', !e.implied && 'scene-edge-draw', on && 'scene-edge-lit', e.implied && 'opacity-60', lit && !on && 'opacity-25')}
                  markerEnd={hierarchy ? undefined : `url(#${marker}-${on ? 'b' : 'a'})`}
                />
              )
            })}
          </svg>
        )}
        {geo &&
          edges.map((e) => {
            if (!e.label) return null
            const p = path(geo.rects[e.from], geo.rects[e.to], e.route, geo.w, boxRects)
            if (!p || p.short) return null
            const at = labelAt(e, p)
            return (
              <button
                key={`lbl-${e.key}`}
                type="button"
                onClick={() => e.cites?.[0] && onCite?.(e.cites[0])}
                onMouseEnter={() => setHot(e.from)}
                title={e.says ? `${e.says} (click to see the passage)` : undefined}
                className={cn(
                  'absolute z-10 max-w-[150px] truncate rounded-md border border-border bg-card px-1.5 py-px text-[11px] text-muted-foreground shadow-soft transition-opacity hover:text-foreground',
                  p.anchor === 'side' ? '-translate-y-1/2' : '-translate-x-1/2 -translate-y-full',
                  lit && !(lit.has(e.from) && lit.has(e.to)) && 'opacity-30',
                )}
                style={{ left: at.x, top: at.y }}
              >
                {e.label}
              </button>
            )
          })}
      </div>
      {crossLinks && (
        <ul className="!mb-0 mt-3 space-y-1 border-t border-border !pl-0 pt-2 text-[12.5px] text-muted-foreground">
          {v.links.map((l, i) => (
            <li key={i} className="!my-0 list-none !pl-0 before:hidden" title={l.says}>
              <span className="text-foreground">{names[l.from]}</span> → <span className="text-foreground">{names[l.to]}</span>
              {l.label && <> ({l.label})</>}
              <Chips cites={l.cites} sources={sources} onCite={onCite} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The arrow from box A to box B. `auto`: side to side when they sit level with each other, else bottom to top
 * (or top to bottom); `h`: always side to side; `elbow`: down a rail on A's left, then across into B (trees);
 * `left`/`right`: out to the margin, along it, and back in (to skip the layers in between).
 */
function path(a: Rect | undefined, b: Rect | undefined, route: Route, w: number, obstacles: Rect[] = []) {
  if (!a || !b) return null
  const level = a.t < b.b && b.t < a.b
  if (route === 'elbow') {
    const x = Math.min(a.l + 14, b.l - 8)
    return { d: `M${x},${a.b} V${b.cy - 6} Q${x},${b.cy} ${x + 6},${b.cy} H${b.l}`, lx: x, ly: b.cy, anchor: 'side' as const, short: true }
  }
  if (route === 'elbowR') {
    const x = Math.max(a.r - 14, b.r + 8)
    return { d: `M${x},${a.b} V${b.cy - 6} Q${x},${b.cy} ${x - 6},${b.cy} H${b.r}`, lx: x, ly: b.cy, anchor: 'side' as const, short: true }
  }
  if (route === 'left' || route === 'right') {
    const left = route === 'left'
    const gx = left ? 6 : w - 6
    const x1 = left ? a.l : a.r
    const x2 = left ? b.l : b.r
    const s = left ? 1 : -1
    const down = b.cy > a.cy ? 1 : -1
    return {
      d: `M${x1},${a.cy} H${gx + 8 * s} Q${gx},${a.cy} ${gx},${a.cy + 8 * down} V${b.cy - 8 * down} Q${gx},${b.cy} ${gx + 8 * s},${b.cy} H${x2}`,
      lx: left ? gx + 4 : gx - 4,
      ly: (a.cy + b.cy) / 2,
      anchor: 'side' as const,
      short: false,
    }
  }
  if (route === 'h' || (route === 'auto' && level)) {
    const right = b.cx >= a.cx
    // a box sits between them on the same row: arc over the row instead of running through it
    const [lo, hi] = right ? [a.r, b.l] : [b.r, a.l]
    const between = obstacles.filter(
      (r) => r !== a && r !== b && r.l >= lo - 1 && r.r <= hi + 1 && r.t < Math.max(a.b, b.b) && r.b > Math.min(a.t, b.t),
    )
    if (between.length) {
      const peak = Math.min(a.t, b.t, ...between.map((r) => r.t)) - 14
      const x1 = a.cx + (right ? 14 : -14)
      const x2 = b.cx + (right ? -14 : 14)
      const c = a.t - (a.t - peak) / 0.75          // a cubic reaches 3/4 of the way to its control points
      return { d: `M${x1},${a.t} C${x1},${c} ${x2},${c} ${x2},${b.t}`, lx: (x1 + x2) / 2, ly: peak, anchor: 'top' as const, short: false }
    }
    const x1 = right ? a.r : a.l
    const x2 = right ? b.l : b.r
    const dx = (x2 - x1) / 2
    return {
      d: `M${x1},${a.cy} C${x1 + dx},${a.cy} ${x2 - dx},${b.cy} ${x2},${b.cy}`,
      lx: (x1 + x2) / 2,
      ly: (a.cy + b.cy) / 2 - 4,
      anchor: 'top' as const,
      short: Math.abs(x2 - x1) < 64,
    }
  }
  // vertical: a wide group meeting another wide group joins at the middle of where they overlap
  const down = b.t >= a.b - 2
  const lo = Math.max(a.l, b.l)
  const hi = Math.min(a.r, b.r)
  const wide = a.r - a.l > 260 && b.r - b.l > 260 && hi - lo > 40
  const x1 = wide ? (lo + hi) / 2 : a.cx
  const x2 = wide ? (lo + hi) / 2 : b.cx
  const y1 = down ? a.b : a.t
  const y2 = down ? b.t : b.b
  const dy = (y2 - y1) / 2
  return {
    d: `M${x1},${y1} C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`,
    lx: (x1 + x2) / 2 + 8,
    ly: (y1 + y2) / 2,
    anchor: 'side' as const,
    short: Math.abs(y2 - y1) < 24,
  }
}
