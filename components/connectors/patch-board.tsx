'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ConnectorInfo } from '@/lib/api'
import { usePrefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { plural } from '@/lib/format'
import { LogoMark } from '@/components/shared/brand'
import { AppIcon } from './app-icon'
import { Board, type Happening, type Item, type Look } from './board'

/** Apps that mostly bring things in float on the left; apps you work or talk in, on the right. */
const LEFT = new Set(['notion', 'drive', 'dropbox', 'web', 'extension', 'docs', 'gmail'])
const SPILL = 90 // how far past its edges the board draws, so a pulled cord isn't cut off

/** Telegram is built in, but only does anything once a chat is linked. */
export const lookOf = (c: ConnectorInfo): Look =>
  c.connected ? 'on' : c.status === 'planned' ? 'soon' : c.status === 'connect' || c.id === 'telegram' ? 'loose' : 'builtin'

const WORD: Record<Look, string> = { on: 'Connected', builtin: 'Built in', loose: 'Connect', soon: 'Planned' }

/**
 * The switchboard. Every app floats on a cord from DocuMind: pull one and its cord stretches, pull too far and the
 * plug comes out (then it asks before disconnecting). An app that isn't connected drifts; bring it in to connect.
 * Everything here can also be done without dragging, from each app's panel.
 */
export function PatchBoard({
  connectors,
  lit,
  onSelect,
  onDisconnect,
}: {
  connectors: ConnectorInfo[]
  lit: (c: ConnectorInfo) => boolean
  onSelect: (id: string) => void
  /** Asks first. Resolves to whether it was disconnected. */
  onDisconnect: (c: ConnectorInfo) => Promise<boolean>
}) {
  const reduced = usePrefersReducedMotion()
  const [board] = useState(() => new Board())
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const hubEl = useRef<HTMLDivElement>(null)
  const tiles = useRef(new Map<string, HTMLElement>())
  const [jacks, setJacks] = useState<{ id: string; x: number; y: number }[]>([])
  const [size, setSize] = useState({ w: 0, h: 560, chime: false })
  const [hover, setHover] = useState<string | null>(null)
  const [held, setHeld] = useState<string | null>(null)
  const [tag, setTag] = useState<{ id: string; text: string; hot?: boolean } | null>(null)
  const press = useRef<{ id: string; x: number; y: number; dragging: boolean } | null>(null)
  const dragged = useRef(false)
  const view = useRef({ hover: null as string | null, lit: (id: string): boolean => !!id })

  const items: Item[] = useMemo(() => connectors.map((c) => ({ id: c.id, look: lookOf(c), side: LEFT.has(c.id) ? -1 : 1 })), [connectors])
  const byId = useMemo(() => new Map(connectors.map((c) => [c.id, c])), [connectors])
  const on = items.filter((i) => i.look === 'on' || i.look === 'builtin').length

  useEffect(() => {
    view.current = { hover: held ?? hover, lit: (id) => !byId.get(id) || lit(byId.get(id)!) }
  })

  // who's on the board, and where
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    board.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const place = () => {
      const w = el.clientWidth
      if (!w) return
      const { height, jacks } = board.layout(w, items)
      setJacks(jacks)
      setSize({ w, h: height, chime: board.chime })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
  }, [board, items, reduced])

  // the clock: only while the board is on screen
  useEffect(() => {
    const el = stage.current
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!el || !cv || !ctx || !size.w) return
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    cv.width = (size.w + SPILL * 2) * dpr
    cv.height = (size.h + SPILL * 2) * dpr
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      board.step(Math.min(0.05, (now - last) / 1000))
      last = now
      for (const b of board.bodies.values()) {
        const t = tiles.current.get(b.id)
        if (!t) continue
        t.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) rotate(${b.a.toFixed(2)}deg) scale(${b.s.toFixed(3)})`
        t.style.setProperty('--pull', b.pull.toFixed(2))
      }
      const { hub } = board
      if (hubEl.current) hubEl.current.style.transform = `translate(${hub.ox.toFixed(1)}px, ${hub.oy.toFixed(1)}px) rotate(${(hub.ox * 0.12).toFixed(2)}deg)`
      ctx.setTransform(dpr, 0, 0, dpr, SPILL * dpr, SPILL * dpr)
      ctx.clearRect(-SPILL, -SPILL, size.w + SPILL * 2, size.h + SPILL * 2)
      board.draw(ctx, { dark: document.documentElement.classList.contains('dark'), ...view.current })
      raf = requestAnimationFrame(frame)
    }
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (!e.isIntersecting) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    })
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [board, size])

  useEffect(() => {
    board.onHappening = (what: Happening, id: string) => {
      const name = byId.get(id)?.name
      if (what === 'snap') setTag({ id, text: 'Let go to disconnect', hot: true })
      else if (what === 'replug') setTag({ id, text: 'Plugged back in' })
      else if (what === 'near') setTag({ id, text: 'Let go to connect', hot: true })
      else if (what === 'far') setTag({ id, text: 'Bring it to DocuMind' })
      else if (what === 'slip') {
        press.current = null
        setHeld(null)
        setTag({ id, text: `${name} is built in, so it stays` })
        setTimeout(() => setTag((t) => (t?.id === id ? null : t)), 2200)
      }
    }
  }, [board, byId])

  const at = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  const down = (e: React.PointerEvent, id: string) => {
    // a finger scrolls the page; tapping still opens the app
    if (e.button !== 0 || e.pointerType === 'touch') return
    dragged.current = false
    press.current = { id, x: e.clientX, y: e.clientY, dragging: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const move = (e: React.PointerEvent) => {
    const p = at(e)
    board.pointer.vx = (p.x - board.pointer.x) * 60
    board.pointer.vy = (p.y - board.pointer.y) * 60
    board.pointer.x = p.x
    board.pointer.y = p.y
    const pr = press.current
    if (!pr) return
    if (!pr.dragging && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 6) {
      const b = board.bodies.get(pr.id)
      if (!b) return
      pr.dragging = dragged.current = true
      b.hold = null
      b.drag = { dx: b.x - p.x, dy: b.y - p.y }
      setHeld(pr.id)
      setTag(b.look === 'on' ? { id: pr.id, text: 'Keep pulling to unplug it' } : b.look === 'loose' ? { id: pr.id, text: 'Bring it to DocuMind' } : null)
    }
  }

  const up = async () => {
    const pr = press.current
    press.current = null
    if (!pr?.dragging) return
    const b = board.bodies.get(pr.id)
    const c = byId.get(pr.id)
    setHeld(null)
    setTag(null)
    if (!b || !c) return
    b.drag = null
    b.vx = Math.max(-900, Math.min(900, b.vx))
    b.vy = Math.max(-900, Math.min(900, b.vy))
    if (b.look === 'on' && !b.plugged && !b.reeling) {
      b.hold = { x: b.x, y: b.y }
      const gone = await onDisconnect(c)
      b.hold = null
      if (!gone) board.plugIn(b)
    } else if (b.look === 'loose' && b.near) {
      b.near = false
      onSelect(c.id)
    }
  }

  const shown = held ?? hover
  const c = shown ? byId.get(shown) : null

  return (
    <div
      ref={stage}
      className="board relative"
      data-chime={size.chime || undefined}
      style={{ height: size.h }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => {
        if (!press.current) board.pointer.x = board.pointer.y = -9999
      }}
    >
      <canvas ref={canvas} className="pointer-events-none absolute" style={{ left: -SPILL, top: -SPILL, width: size.w + SPILL * 2, height: size.h + SPILL * 2 }} aria-hidden="true" />

      <div className="pointer-events-none absolute z-[2]" style={{ left: board.hub.x - board.hub.w / 2, top: board.hub.y - board.hub.h / 2, width: board.hub.w, height: board.hub.h }}>
        <div ref={hubEl} className={cn('counter hub-plate relative flex size-full items-center justify-center gap-4 rounded-[34px] bg-background px-4 text-foreground', !size.chime && 'flex-col')}>
          <span className={cn('hub relative flex shrink-0 items-center justify-center', size.chime ? 'size-14 rounded-[18px]' : 'size-20 rounded-[24px]')}>
            <LogoMark className={size.chime ? 'size-11' : 'size-16'} />
          </span>
          <span key={c?.id ?? 'all'} className={cn('hub-says min-w-0 text-[14px] leading-snug', !size.chime && 'h-32 text-center')}>
            {c && !size.chime ? (
              <>
                <span className="block font-medium">{c.name}</span>
                <span className="mt-1 block text-[12.5px] leading-snug text-muted-foreground line-clamp-6">{c.summary}</span>
              </>
            ) : (
              <>
                {on ? plural(on, 'app') : 'Nothing'}
                <span className="block text-muted-foreground">plugged in</span>
              </>
            )}
          </span>
          {jacks.map((j) => (
            <span key={j.id} className="jack absolute" style={{ left: `calc(50% + ${j.x}px)`, top: `calc(50% + ${j.y}px)` }} />
          ))}
        </div>
      </div>

      <ul aria-label="Your apps">
        {items.map((i) => {
          const app = byId.get(i.id)!
          return (
            <li key={i.id}>
              <button
                ref={(el) => {
                  if (el) tiles.current.set(i.id, el)
                  else tiles.current.delete(i.id)
                }}
                className="float-app"
                data-state={i.look}
                data-held={held === i.id || undefined}
                data-dim={!lit(app) || undefined}
                onPointerDown={(e) => down(e, i.id)}
                onPointerEnter={() => {
                  if (press.current) return
                  setHover(i.id)
                  board.pluck(i.id)
                }}
                onPointerLeave={() => setHover((h) => (h === i.id ? null : h))}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(i.id)}
                onBlur={() => setHover(null)}
                onClick={() => {
                  if (dragged.current) dragged.current = false
                  else onSelect(i.id)
                }}
                aria-label={`${app.name}: ${app.expired ? 'reconnect' : WORD[i.look].toLowerCase()}. ${app.summary}`}
              >
                <AppIcon id={i.id} className="float-tile !size-16 !rounded-[20px] [&_svg]:!size-7" />
                <span className="float-label">
                  <span className="float-name">{app.name}</span>
                  {tag?.id === i.id ? (
                    <span className={cn('float-says', tag.hot ? 'bg-brand text-brand-foreground' : 'bg-ink text-ink-foreground')}>{tag.text}</span>
                  ) : (
                    <span className={cn('float-state', i.look === 'loose' ? 'font-medium text-brand' : i.look === 'on' ? 'text-success' : 'text-muted-foreground')}>{app.expired ? 'Reconnect' : WORD[i.look]}</span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
