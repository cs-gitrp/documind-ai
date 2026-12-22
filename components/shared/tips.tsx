'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * Every hover text on the site, drawn as one of our slips instead of the browser's grey box.
 *
 * Nothing has to change where a tip is written: any element with a `title` (or `data-tip`) gets it. On the first hover
 * the title moves to `data-tip` (so the browser's own box never appears) and to `aria-description` (so screen readers
 * still hear it). Tips come after a short pause, at once when moving from one to the next, on keyboard focus too,
 * and never for touch. "(Ctrl K)" at the end of a tip is drawn as keys.
 */
const SLOW = 480      // ms before the first tip
const QUICK = 60      // ms when one was just showing
const WARM = 650      // ms after a tip closes that the next still counts as quick
const GAP = 9

interface Shown {
  text: string
  keys: string[]
  x: number
  y: number
  below: boolean
  arrow: number
}

function own(el: Element): HTMLElement | null {
  const at = el.closest<HTMLElement>('[title], [data-tip]')
  if (!at || at.closest('[data-no-tip]') || at.tagName === 'IFRAME' || at instanceof SVGElement) return null
  const title = at.getAttribute('title')
  if (title !== null) {
    if (title.trim()) {
      at.dataset.tip = title
      if (!at.hasAttribute('aria-label') && !at.hasAttribute('aria-description')) at.setAttribute('aria-description', title)
    }
    at.removeAttribute('title')
  }
  return at.dataset.tip?.trim() ? at : null
}

function split(text: string): { text: string; keys: string[] } {
  const m = text.match(/^(.*?)\s*\(((?:Ctrl|Alt|Shift|Cmd|⌘|Esc|Enter|Tab)(?:\s*\+?\s*\S+)*)\)\s*$/)
  return m ? { text: m[1], keys: m[2].split(/\s*\+\s*|\s+/).filter(Boolean) } : { text, keys: [] }
}

export function Tips() {
  const [shown, setShown] = useState<Shown | null>(null)
  const tip = useRef<HTMLDivElement>(null)
  const state = useRef({ el: null as HTMLElement | null, timer: 0, closedAt: 0 })

  useEffect(() => {
    const s = state.current
    const close = () => {
      window.clearTimeout(s.timer)
      if (s.el) s.closedAt = performance.now()
      s.el = null
      setShown(null)
    }
    const place = (el: HTMLElement) => {
      if (!el.isConnected || s.el !== el) return
      const r = el.getBoundingClientRect()
      if (!r.width && !r.height) return
      const { text, keys } = split(el.dataset.tip!)
      setShown({ text, keys, x: r.left + r.width / 2, y: r.top, below: r.top < 120, arrow: 0 })
      requestAnimationFrame(() => {
        const box = tip.current?.getBoundingClientRect()
        if (!box || s.el !== el) return
        const below = r.top - box.height - GAP < 68      // under the top bar: open downwards
        const left = Math.min(Math.max(8, r.left + r.width / 2 - box.width / 2), innerWidth - box.width - 8)
        setShown({ text, keys, x: left, y: below ? r.bottom + GAP : r.top - box.height - GAP, below, arrow: r.left + r.width / 2 - left })
      })
    }
    const open = (el: HTMLElement) => {
      if (s.el === el) return
      window.clearTimeout(s.timer)
      const quick = s.el !== null || performance.now() - s.closedAt < WARM
      s.el = el
      setShown(null)
      s.timer = window.setTimeout(() => place(el), quick ? QUICK : SLOW)
    }
    const over = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const el = own(e.target as Element)
      if (el) open(el)
      else if (s.el && !s.el.contains(e.target as Node)) close()
    }
    const out = (e: PointerEvent) => {
      if (s.el && !(e.relatedTarget instanceof Node && s.el.contains(e.relatedTarget))) close()
    }
    const focus = (e: FocusEvent) => {
      const el = (e.target as Element).matches?.(':focus-visible') ? own(e.target as Element) : null
      if (el) open(el)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('pointerover', over, true)
    document.addEventListener('pointerout', out, true)
    document.addEventListener('focusin', focus, true)
    document.addEventListener('focusout', close, true)
    document.addEventListener('pointerdown', close, true)
    document.addEventListener('keydown', key, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('blur', close)
    return () => {
      close()
      document.removeEventListener('pointerover', over, true)
      document.removeEventListener('pointerout', out, true)
      document.removeEventListener('focusin', focus, true)
      document.removeEventListener('focusout', close, true)
      document.removeEventListener('pointerdown', close, true)
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('blur', close)
    }
  }, [])

  if (!shown) return null
  return createPortal(
    <div
      ref={tip}
      role="tooltip"
      className="tip"
      data-below={shown.below || undefined}
      data-placed={shown.arrow ? '' : undefined}
      style={{ left: shown.x, top: shown.y, ['--arrow' as string]: `${shown.arrow}px` }}
    >
      {shown.text}
      {shown.keys.length > 0 && (
        <span className="tip-keys">
          {shown.keys.map((k) => <kbd key={k}>{k}</kbd>)}
        </span>
      )}
    </div>,
    document.body,
  )
}
