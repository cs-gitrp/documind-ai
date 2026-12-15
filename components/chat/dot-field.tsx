'use client'

import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/lib/motion'

/** DocuMind's colours for the dashes around the cursor, picked by the dash's angle. */
const HUES = ['#e2552b', '#f59e0b', '#8b5cf6', '#3b82f6', '#e2552b']
const SPACING = 22          // px between dots
const RADIUS = 320          // px: how far the cursor reaches
const PUSH = 10             // px: how far dots move away at the centre
const DOT = 0.9             // px: dot radius

function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * t))
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

/**
 * The new chat's background: a field of dots that ripples around the cursor. Near it, dots move outward and stretch
 * into short dashes coloured by direction; the cursor is followed with a soft lag, and dots spring back when it
 * leaves. Without a cursor a slow wave keeps the field alive. One canvas, redrawn each frame only while visible;
 * still for people who prefer reduced motion.
 */
export function DotField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let w = 0
    let h = 0
    let dots: { x: number; y: number; ox: number; oy: number; calm: number }[] = []
    let dotColor = 'rgba(128,128,128,0.35)'
    const target = { x: -9999, y: -9999 }
    const cur = { x: -9999, y: -9999 }
    let strength = 0          // 0..1: fades the ripple in when the cursor arrives and out when it leaves
    let inside = false
    let raf = 0
    let t0 = performance.now()

    const resize = () => {
      const r = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = r.width
      h = r.height
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      dots = []
      // behind the content column (centred, about 800px wide) the dots fade out so text and cards stay clear
      const rx = Math.min(w * 0.5, 430)
      const ry = h * 0.4
      for (let y = SPACING / 2; y < h; y += SPACING)
        for (let x = SPACING / 2; x < w; x += SPACING) {
          const e = ((x - w / 2) / rx) ** 2 + ((y - h / 2) / ry) ** 2
          const calm = e < 1 ? 0 : e > 1.8 ? 2 : 1          // 0 behind the content, 1 at its edge, 2 outside
          dots.push({ x, y, ox: 0, oy: 0, calm })
        }
      const fg = getComputedStyle(canvas).color || 'rgb(128,128,128)'
      // light theme: faint dots that stay out of the text's way; dark theme: a touch brighter so they're still seen
      // the theme's colours may be oklch/lab, so paint one pixel and read it back as plain RGB
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = fg
      ctx.fillRect(0, 0, 1, 1)
      const [cr, cg, cb] = ctx.getImageData(0, 0, 1, 1).data
      ctx.clearRect(0, 0, 1, 1)
      const lightText = (cr * 299 + cg * 587 + cb * 114) / 1000 > 128
      dotColor = `rgba(${cr},${cg},${cb},${lightText ? 0.24 : 0.11})`
    }

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height
      if (inside) {
        target.x = x
        target.y = y
        if (cur.x < -999) {
          cur.x = x
          cur.y = y
        }
      }
    }
    const onLeave = () => (inside = false)

    const draw = (now: number) => {
      const time = (now - t0) / 1000
      cur.x += (target.x - cur.x) * 0.07
      cur.y += (target.y - cur.y) * 0.07
      strength += ((inside && !reduced ? 1 : 0) - strength) * 0.04
      ctx.clearRect(0, 0, w, h)
      const plain = [new Path2D(), new Path2D(), new Path2D()]
      for (const d of dots) {
        const dx = d.x - cur.x
        const dy = d.y - cur.y
        const dist = Math.hypot(dx, dy)
        const near = strength > 0.01 && dist < RADIUS ? (1 - dist / RADIUS) * strength : 0
        // ambient wave when idle, the cursor's push when near; both eased so nothing jumps
        const wave = reduced ? 0 : Math.sin(d.x * 0.012 + time * 0.9) * Math.cos(d.y * 0.012 + time * 0.7) * 1.6 * (1 - strength)
        const tx = near ? (dx / (dist || 1)) * PUSH * near * near : 0
        const ty = near ? (dy / (dist || 1)) * PUSH * near * near : wave
        d.ox += (tx - d.ox) * 0.08
        d.oy += (ty - d.oy) * 0.08
        const px = d.x + d.ox
        const py = d.y + d.oy
        if (near > 0.04) {
          const ang = Math.atan2(dy, dx)
          const f = ((ang + Math.PI) / (Math.PI * 2)) * (HUES.length - 1)
          const i = Math.floor(f)
          ctx.strokeStyle = mix(HUES[i], HUES[i + 1], f - i)
          ctx.globalAlpha = Math.min(0.9, 0.2 + near * 0.9) * (d.calm === 0 ? 0.6 : 1)
          ctx.lineWidth = 2
          ctx.lineCap = 'round'
          const len = 1 + near * 5.5
          ctx.beginPath()
          ctx.moveTo(px - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5)
          ctx.lineTo(px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5)
          ctx.stroke()
          ctx.globalAlpha = 1
        } else {
          plain[d.calm].moveTo(px + DOT, py)
          plain[d.calm].arc(px, py, DOT, 0, Math.PI * 2)
        }
      }
      ctx.fillStyle = dotColor
      ;[0.18, 0.55, 1].forEach((a, i) => {                  // three paths: behind the content, its edge, outside
        ctx.globalAlpha = a
        ctx.fill(plain[i])
      })
      ctx.globalAlpha = 1
      if (!document.hidden) raf = requestAnimationFrame(draw)
    }

    const onVisible = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) {
        t0 = performance.now()
        raf = requestAnimationFrame(draw)
      }
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const themeWatch = new MutationObserver(resize)
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'style'] })
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    document.addEventListener('visibilitychange', onVisible)
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      themeWatch.disconnect()
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reduced])

  return <canvas ref={ref} aria-hidden="true" className={className} />
}
