'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { MarkerRow } from './marker'

/** Where you are on a long page, and a way to anywhere else on it. `items`: [element id, label]. */
export function Spy({ items, vertical = false, label = 'On this page' }: { items: readonly (readonly [string, string])[]; vertical?: boolean; label?: string }) {
  const [at, setAt] = useState<string>(items[0]?.[0] ?? '')
  const ids = items.map(([id]) => id).join()
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setAt(e.target.id)), { rootMargin: '-22% 0px -72% 0px' })
    ids.split(',').forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [ids])
  return (
    <MarkerRow as="nav" aria-label={label} className={cn('-mx-3 flex', vertical ? 'flex-col items-start gap-1' : 'w-max')}>
      {items.map(([id, name]) => (
        <button
          key={id}
          data-marked={at === id ? 'true' : undefined}
          onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className={cn('whitespace-nowrap rounded-md px-3 py-1 transition-colors', vertical ? 'text-[15px]' : 'text-[14px]', at === id ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
        >
          {name}
        </button>
      ))}
    </MarkerRow>
  )
}
