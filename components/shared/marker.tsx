'use client'

import { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

/**
 * The highlighter, as a "you are here". Wrap a row of links or buttons; the one with aria-current or
 * aria-selected="true" or aria-checked="true" is marked, and the stroke slides to it when that changes.
 */
export function MarkerRow({ className, children, as: As = 'div', ...props }: React.HTMLAttributes<HTMLElement> & { as?: 'div' | 'nav' }) {
  const box = useRef<HTMLElement>(null)
  const stroke = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = box.current
    const mark = stroke.current
    if (!el || !mark) return
    let first = true
    const place = () => {
      const on = el.querySelector<HTMLElement>('[aria-current="page"], [aria-selected="true"], [aria-checked="true"], [data-marked="true"]')
      if (!on) {
        mark.style.opacity = '0'
        return
      }
      if (first) mark.style.transition = 'none'
      // only the words are marked, not the padding around them
      const pad = parseFloat(getComputedStyle(on).paddingLeft) || 0
      mark.style.opacity = '1'
      mark.style.transform = `translate(${on.offsetLeft + pad - 4}px, ${on.offsetTop + on.offsetHeight / 2 + 1}px)`
      mark.style.width = `${on.offsetWidth - pad * 2 + 8}px`
      if (first) {
        void mark.offsetWidth
        mark.style.transition = ''
        first = false
      }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(el)
    const mo = new MutationObserver(place)
    mo.observe(el, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current', 'aria-selected', 'aria-checked', 'data-marked'] })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [])

  return (
    <As ref={box as never} className={cn('marker-row relative isolate', className)} {...props}>
      <span ref={stroke} className="marker-stroke" aria-hidden="true" />
      {children}
    </As>
  )
}
