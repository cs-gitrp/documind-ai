'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return reduced
}

/**
 * Adds data-shown="true" when the element scrolls into view (pairs with the
 * .reveal class). Returns a callback ref, so it also works for elements that
 * mount later (e.g. after data loads), not only on first render.
 */
export function useReveal<T extends HTMLElement>(options: IntersectionObserverInit = { rootMargin: '0px 0px -8% 0px' }) {
  const observer = useRef<IntersectionObserver | null>(null)
  useEffect(() => () => observer.current?.disconnect(), [])
  return useCallback(
    (el: T | null) => {
      observer.current?.disconnect()
      if (!el) return
      const io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          el.dataset.shown = 'true'
          io.disconnect()
        }
      }, options)
      io.observe(el)
      observer.current = io
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
}

/**
 * Pointer-follow light for .spotlight elements. One listener on a container
 * updates --mx/--my on whichever .spotlight child is under the cursor.
 */
export function useSpotlightGroup<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const onMove = (e: PointerEvent) => {
      root.querySelectorAll<HTMLElement>('.spotlight').forEach((el) => {
        const r = el.getBoundingClientRect()
        el.style.setProperty('--mx', `${e.clientX - r.left}px`)
        el.style.setProperty('--my', `${e.clientY - r.top}px`)
      })
    }
    root.addEventListener('pointermove', onMove)
    return () => root.removeEventListener('pointermove', onMove)
  }, [])
  return ref
}
