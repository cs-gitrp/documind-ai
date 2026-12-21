'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { CHAPTERS } from './facts'

/**
 * The thumb index: the cut tabs down the edge of a printed manual. The chapter you're in is pulled out with its
 * name; press any tab to open the manual there. Hidden until you're past the cover, and on narrow screens.
 */
export function Thumbs() {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const els = CHAPTERS.map((c) => document.getElementById(c.id)).filter(Boolean) as HTMLElement[]
    const seen = new Map<number, boolean>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(Number((e.target as HTMLElement).dataset.chapter), e.isIntersecting)
        const on = [...seen].filter(([, v]) => v).map(([k]) => k)
        setAt(on.length ? Math.min(...on) : null)
      },
      { rootMargin: '-40% 0px -55% 0px' },
    )
    els.forEach((e) => io.observe(e))
    return () => io.disconnect()
  }, [])

  return (
    <nav className={cn('thumbs', at !== null && 'is-on')} aria-label="Chapters">
      {CHAPTERS.map((c) => (
        <a key={c.id} href={`#${c.id}`} className={cn('thumb', at === c.n && 'is-here')} aria-current={at === c.n ? 'true' : undefined} style={{ ['--i' as string]: c.n - 1 }}>
          <span className="thumb-no">{String(c.n).padStart(2, '0')}</span>
          <span className="thumb-name">{c.title}</span>
        </a>
      ))}
    </nav>
  )
}
