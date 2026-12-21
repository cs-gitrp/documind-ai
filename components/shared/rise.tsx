'use client'

import { Fragment } from 'react'
import { useReveal } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * A headline whose words come up from behind a line, one after another. *Stars* mark the word set in the book
 * italic. It waits until it's on screen. Give it a key to play it again.
 */
export function Rise({ text, className, delay = 0, plain = false }: { text: string; className?: string; delay?: number; /** someone's own words: stars are just stars */ plain?: boolean }) {
  const ref = useReveal<HTMLSpanElement>()
  let i = 0
  return (
    <span ref={ref} className={cn('rise', className)}>
      <span className="sr-only select-none">{(plain ? text : text.replace(/\*/g, '')).replace(/\n/g, ' ')}</span>
      <span aria-hidden="true">
        {text.split('\n').map((line, l) => (
          <Fragment key={l}>
            {l > 0 && <br />}
            {(plain ? [line] : line.split(/(\*[^*]+\*)/)).flatMap((part, p) =>
              (plain ? part : part.replace(/\*/g, ''))
                .split(/(\s+)/)
                .filter(Boolean)
                .map((w, j) =>
                  /^\s+$/.test(w) ? (
                    ' '
                  ) : (
                    <span key={`${p}-${j}`} className="rise-mask">
                      <span className={cn('rise-word', !plain && part.startsWith('*') && 'accent-word')} style={{ animationDelay: `${delay + i++ * 48}ms` }}>
                        {w}
                      </span>
                    </span>
                  ),
                ),
            )}
          </Fragment>
        ))}
      </span>
    </span>
  )
}
