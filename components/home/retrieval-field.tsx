'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

interface Line {
  x: number
  y: number
  w: number
  heat: number
}

/**
 * Canvas of faint "text lines". The pointer acts as a retriever: nearby lines
 * get a highlighter stroke that decays after it moves on. Without a pointer, a
 * slow scanner drifts across so the field never looks frozen.
 */
export function RetrievalField({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let lines: Line[] = []
    let w = 0
    let h = 0
    let dpr = 1
    let raf = 0
    let visible = true
    let t = 0
    const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, active: false, last: 0 }
    const colors = { line: 'rgba(0,0,0,.07)', hit: 'rgba(250,210,80,.8)', ink: 'rgba(0,0,0,.35)' }

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement)
      colors.line = cs.getPropertyValue('--field-line').trim() || colors.line
      colors.hit = cs.getPropertyValue('--field-hit').trim() || colors.hit
      colors.ink = cs.getPropertyValue('--muted-foreground').trim() || colors.ink
    }

    // Deterministic pseudo-random so the layout is stable between renders.
    let seed = 7
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    const layout = () => {
      const rect = canvas.getBoundingClientRect()
      w = rect.width
      h = rect.height
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      seed = 7
      lines = []
      // Columns of "pages", each with paragraphs of lines.
      const colW = w < 640 ? w - 32 : Math.min(260, Math.max(180, w / 5))
      const gutter = w < 640 ? 0 : 44
      const cols = Math.max(1, Math.floor((w + gutter) / (colW + gutter)))
      const startX = (w - (cols * colW + (cols - 1) * gutter)) / 2
      const lineGap = 13
      for (let c = 0; c < cols; c++) {
        let y = 18 + rand() * 30
        const x0 = startX + c * (colW + gutter)
        while (y < h - 12) {
          const paragraph = 3 + Math.floor(rand() * 5)
          for (let i = 0; i < paragraph && y < h - 12; i++) {
            const last = i === paragraph - 1
            const lw = last ? colW * (0.3 + rand() * 0.4) : colW * (0.82 + rand() * 0.18)
            lines.push({ x: x0, y, w: lw, heat: 0 })
            y += lineGap
          }
          y += lineGap * 1.1
        }
      }
    }

    const draw = (dt: number) => {
      t += dt
      ctx.clearRect(0, 0, w, h)
      // Idle scanner: a slow Lissajous drift when the pointer is away.
      const idle = !pointer.active || performance.now() - pointer.last > 2600
      if (idle) {
        pointer.tx = w * (0.5 + 0.38 * Math.sin(t * 0.00023))
        pointer.ty = h * (0.5 + 0.32 * Math.sin(t * 0.00037 + 1.3))
      }
      const ease = idle ? 0.04 : 0.16
      pointer.x += (pointer.tx - pointer.x) * ease
      pointer.y += (pointer.ty - pointer.y) * ease

      const radius = Math.min(170, Math.max(110, w / 8))
      for (const l of lines) {
        // Distance from pointer to the nearest point on the line segment.
        const cx = Math.max(l.x, Math.min(pointer.x, l.x + l.w))
        const dx = pointer.x - cx
        const dy = (pointer.y - l.y) * 1.6
        const d = Math.sqrt(dx * dx + dy * dy)
        const target = d < radius ? Math.pow(1 - d / radius, 1.6) : 0
        l.heat = target > l.heat ? l.heat + (target - l.heat) * 0.25 : l.heat * 0.965
        ctx.fillStyle = colors.line
        ctx.fillRect(l.x, l.y, l.w, 2)
        if (l.heat > 0.02) {
          ctx.globalAlpha = Math.min(1, l.heat * 1.15)
          ctx.fillStyle = colors.hit
          const hw = l.w * Math.min(1, 0.25 + l.heat)
          ctx.beginPath()
          ctx.roundRect(l.x - 2, l.y - 3, hw + 4, 8, 3)
          ctx.fill()
          ctx.globalAlpha = 1
        }
      }
    }

    let prev = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(64, now - prev)
      prev = now
      if (visible) draw(dt)
      raf = requestAnimationFrame(loop)
    }

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      pointer.active = x >= -40 && y >= -40 && x <= r.width + 40 && y <= r.height + 40
      if (!pointer.active) return
      pointer.tx = x
      pointer.ty = y
      pointer.last = performance.now()
    }

    readColors()
    layout()
    pointer.x = pointer.tx = w * 0.62
    pointer.y = pointer.ty = h * 0.45

    const ro = new ResizeObserver(() => {
      layout()
      if (reduced) draw(0)
    })
    ro.observe(canvas)
    const mo = new MutationObserver(() => {
      readColors()
      if (reduced) draw(0)
    })
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting))
    io.observe(canvas)

    if (reduced) {
      // One still frame with a few passages marked.
      for (let i = 0; i < 40; i++) draw(16)
    } else {
      window.addEventListener('pointermove', onMove, { passive: true })
      raf = requestAnimationFrame(loop)
    }

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      ro.disconnect()
      mo.disconnect()
      io.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className={cn('pointer-events-none block h-full w-full', className)} aria-hidden="true" />
}
