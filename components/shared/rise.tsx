'use client'

import { Fragment } from 'react'
import { useReveal } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * A headline whose words come up from behind a line, one after another. *Stars* mark the word set in the book
 * italic. It waits until it's on screen. Give it a key to play it again.
 */
export function Rise({ text, className, delay = 0 }: { text: string; className?: string; delay?: number }) {
  const ref = useReveal<HTMLSpanElement>()
  let i = 0
  return (
    <span ref={ref} className={cn('rise', className)}>
      <span className="sr-only">{text.replace(/\*/g, '').replace(/\n/g, ' ')}</span>
      <span aria-hidden="true">
        {text.split('\n').map((line, l) => (
          <Fragment key={l}>
            {l > 0 && <br />}
            {line.split(/(\*[^*]+\*)/).flatMap((part, p) =>
              part
                .replace(/\*/g, '')
                .split(/(\s+)/)
                .filter(Boolean)
                .map((w, j) =>
                  /^\s+$/.test(w) ? (
                    ' '
                  ) : (
                    <span key={`${p}-${j}`} className="rise-mask">
                      <span className={cn('rise-word', part.startsWith('*') && 'accent-word')} style={{ animationDelay: `${delay + i++ * 48}ms` }}>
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
