'use client'

import { useEffect, useRef, useState } from 'react'
import './site-cursor.css'

/**
 * DocuMind's own cursor: a small arrow in the theme's ink with a paper edge, so it reads on both themes, that glides a
 * few milliseconds behind the mouse. It turns into a pointing hand over anything you can press, an open hand over
 * things you can drag and a closed one while you drag. Text fields keep the system's text cursor, frames (a PDF, a
 * picker) keep theirs, touch screens never see it, and Settings can switch back to the system cursor.
 */
export const CURSOR_KEY = 'documind_cursor'
const CURSOR_EVENT = 'documind:cursor'
export type CursorChoice = 'documind' | 'system'

const TAU_MS = 14            // how far it trails: about 15 ms behind, enough to feel like it glides, never to lag
const CLICKABLE = [
  'a[href]', 'button', 'summary', 'label[for]', 'select', '[role="button"]', '[role="link"]', '[role="menuitem"]',
  '[role="menuitemradio"]', '[role="menuitemcheckbox"]', '[role="option"]', '[role="tab"]', '[role="switch"]',
  '[role="checkbox"]', '[role="radio"]', 'input[type="checkbox"]', 'input[type="radio"]', 'input[type="range"]',
  'input[type="file"]', 'input[type="color"]', 'input[type="submit"]', 'input[type="button"]', '.cursor-pointer',
].join(',')
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="color"]):not([type="submit"]):not([type="button"]),textarea,[contenteditable=""],[contenteditable="true"]'
const DRAGGABLE = '.float-app,.cursor-grab,[data-cursor="grab"]'
const DISABLED = 'button:disabled,[aria-disabled="true"],[data-disabled]'
const PLAIN = '.cursor-default,.cursor-help'

/** One solid shape per hand, drawn like the arrow: the page's ink with a paper edge, opaque, about the arrow's size.
 *  (14 Dec: an outline icon hand let text show through and was twice as wide as the arrow.) */
export const POINTING = 'M6.35 1.2C5.6 1.2 5.05 1.8 5.05 2.55V10.1L4.1 9.2C3.45 8.6 2.45 8.6 1.85 9.25C1.25 9.9 1.3 10.85 1.9 11.5L4.75 15.05C5.35 15.85 5.7 16.8 5.7 17.8V19H12.75V17.75C13.7 16.55 14.2 15.05 14.2 13.5V11C14.2 10.4 13.7 9.9 13.1 9.9C12.5 9.9 12 10.4 12 11V10.2C12 9.6 11.5 9.1 10.9 9.1C10.3 9.1 9.8 9.6 9.8 10.2V9.5C9.8 8.9 9.3 8.4 8.7 8.4C8.1 8.4 7.65 8.85 7.6 9.4V2.55C7.6 1.8 7.05 1.2 6.35 1.2Z'
const CLOSED = 'M6.3 8.2C5.6 8.2 5.05 8.7 5.05 9.3V10.1L4.1 9.2C3.45 8.6 2.45 8.6 1.85 9.25C1.25 9.9 1.3 10.85 1.9 11.5L4.75 15.05C5.35 15.85 5.7 16.8 5.7 17.8V19H12.75V17.75C13.7 16.55 14.2 15.05 14.2 13.5V11C14.2 10.4 13.7 9.9 13.1 9.9C12.5 9.9 12 10.4 12 11V10.2C12 9.6 11.5 9.1 10.9 9.1C10.3 9.1 9.8 9.6 9.8 10.2V9.5C9.8 8.9 9.3 8.4 8.7 8.4C8.1 8.4 7.65 8.85 7.6 9.4C7.55 8.75 7 8.2 6.3 8.2Z'
export const CREASES = 'M7.6 9.6V12.2M9.8 10.5V12.6M12 11.3V13'

type Kind = 'arrow' | 'point' | 'grab' | 'grabbing' | 'no' | 'off'

// The surface under the mouse, light or dark, read from the first painted background up the tree (any colour format,
// through a 1x1 canvas). The cursor takes the opposite ink: a light hand on a light button looked washed out (14 Dec).
const tones = new Map<string, 'light' | 'dark' | null>()
let probe: CanvasRenderingContext2D | null = null
function toneOf(color: string): 'light' | 'dark' | null {
  if (tones.has(color)) return tones.get(color)!
  probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
  let tone: 'light' | 'dark' | null = null
  if (probe) {
    probe.clearRect(0, 0, 1, 1)
    probe.fillStyle = color
    probe.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data
    if (a > 200) tone = 0.2126 * r + 0.7152 * g + 0.0722 * b > 150 ? 'light' : 'dark'
  }
  tones.set(color, tone)
  return tone
}
function surfaceOf(el: Element | null): 'light' | 'dark' {
  for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
    const tone = toneOf(getComputedStyle(e).backgroundColor)
    if (tone) return tone
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function kindOf(el: Element | null, down: boolean): Kind {
  if (!el || el.tagName === 'IFRAME') return 'off'
  if (el.closest(TYPING)) return 'off'
  const drag = el.closest(DRAGGABLE)
  if (drag) return down || drag.hasAttribute('data-held') ? 'grabbing' : 'grab'
  if (el.closest(DISABLED)) return 'no'
  const click = el.closest(CLICKABLE)
  const plain = el.closest(PLAIN)
  if (plain && (!click || click.contains(plain))) return 'arrow'
  return click ? 'point' : 'arrow'
}

export function cursorChoice(): CursorChoice {
  if (typeof window === 'undefined') return 'documind'
  return localStorage.getItem(CURSOR_KEY) === 'system' ? 'system' : 'documind'
}

export function setCursorChoice(c: CursorChoice) {
  localStorage.setItem(CURSOR_KEY, c)
  window.dispatchEvent(new Event(CURSOR_EVENT))
}

export function useCursorChoice(): [CursorChoice, (c: CursorChoice) => void] {
  const [c, setC] = useState<CursorChoice>('documind')
  useEffect(() => {
    const read = () => setC(cursorChoice())
    read()
    window.addEventListener(CURSOR_EVENT, read)
    return () => window.removeEventListener(CURSOR_EVENT, read)
  }, [])
  return [c, setCursorChoice]
}

export function SiteCursor() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fine = matchMedia('(pointer: fine) and (hover: hover)')
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const root = document.documentElement
    let on = false
    let shown = false
    let down = false
    let x = 0, y = 0, tx = 0, ty = 0
    let raf = 0
    let last = 0

    const frame = (t: number) => {
      const dt = last ? Math.min(64, t - last) : 16
      last = t
      const k = still.matches ? 1 : 1 - Math.exp(-dt / TAU_MS)
      x += (tx - x) * k
      y += (ty - y) * k
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`
      if (Math.abs(tx - x) > 0.05 || Math.abs(ty - y) > 0.05) raf = requestAnimationFrame(frame)
      else {
        raf = 0
        last = 0
      }
    }
    let lastTarget: Element | null = null
    const setSurface = (t: Element | null) => {
      if (t === lastTarget) return
      lastTarget = t
      const tone = surfaceOf(t)
      if (el.dataset.surface !== tone) el.dataset.surface = tone
    }
    const setKind = (k: Kind) => {
      if (el.dataset.kind !== k) el.dataset.kind = k
    }
    // the system cursor is swapped out only while this one is on screen: a page that loads under a still mouse,
    // or a mouse that leaves the window, always has a cursor
    const hide = () => {
      shown = false
      el.dataset.shown = 'false'
      root.classList.remove('dm-cursor')
    }
    const enable = () => {
      on = fine.matches && cursorChoice() === 'documind'
      if (!on) hide()
    }

    const move = (e: PointerEvent) => {
      if (!on) return
      if (e.pointerType !== 'mouse') return hide()        // a touch or a pen: the system knows best
      tx = e.clientX
      ty = e.clientY
      if (!shown) {
        x = tx
        y = ty
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`
        shown = true
        el.dataset.shown = 'true'
        root.classList.add('dm-cursor')
      }
      setKind(kindOf(e.target as Element, down))
      setSurface(e.target as Element)
      if (!raf) raf = requestAnimationFrame(frame)
    }
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      down = true
      el.dataset.down = 'true'
      setKind(kindOf(e.target as Element, true))
    }
    const release = (e: PointerEvent) => {
      down = false
      el.dataset.down = 'false'
      setKind(kindOf(e.target as Element, false))
    }
    // the page moved under a still mouse (scrolling, a menu opening): look again at what's under it
    const relook = () => {
      if (!on || !shown) return
      const under = document.elementFromPoint(tx, ty)
      setKind(kindOf(under, down))
      setSurface(under)
    }
    const out = (e: PointerEvent) => {
      if (!e.relatedTarget) hide()                         // left the window
    }

    enable()
    fine.addEventListener('change', enable)
    window.addEventListener(CURSOR_EVENT, enable)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerover', move, { passive: true })
    window.addEventListener('pointerdown', press, { passive: true })
    window.addEventListener('pointerup', release, { passive: true })
    document.addEventListener('pointerout', out, { passive: true })
    window.addEventListener('scroll', relook, { passive: true, capture: true })
    window.addEventListener('blur', hide)
    return () => {
      cancelAnimationFrame(raf)
      root.classList.remove('dm-cursor')
      fine.removeEventListener('change', enable)
      window.removeEventListener(CURSOR_EVENT, enable)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerover', move)
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      document.removeEventListener('pointerout', out)
      window.removeEventListener('scroll', relook, { capture: true })
      window.removeEventListener('blur', hide)
    }
  }, [])

  return (
    <div ref={ref} className="site-cursor" data-kind="arrow" data-shown="false" aria-hidden="true">
      <svg className="shape arrow" viewBox="0 0 24 24">
        <path className="arrow-body" d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.12a.5.5 0 0 1-.95.06z" />
      </svg>
      <svg className="shape point" viewBox="0 0 16 20">
        <path className="hand-body" d={POINTING} />
        <path className="hand-crease" d={CREASES} />
      </svg>
      <svg className="shape grab" viewBox="0 0 16 20">
        <path className="hand-body" d={CLOSED} />
        <path className="hand-crease" d={CREASES} />
      </svg>
      <svg className="shape grabbing" viewBox="0 0 16 20">
        <path className="hand-body" d={CLOSED} />
        <path className="hand-crease" d={CREASES} />
      </svg>
    </div>
  )
}
