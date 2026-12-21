'use client'

import { useEffect } from 'react'
import { RotateCcw } from 'lucide-react'
import { Loose } from '@/components/shared/loose'
import { btn } from '@/components/shared/brand'
import { reportUrl } from '@/lib/report'

/** A page that broke while being drawn. The bar above still works, so you can always go elsewhere. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error])
  return (
    <Loose
      title={'Something\ncame *loose*'}
      actions={
        <>
          <button onClick={reset} className={btn.accent}>
            <RotateCcw /> Try again
          </button>
          <a href={reportUrl({ what: 'A page broke', detail: error.digest })} target="_blank" rel="noopener noreferrer" className={btn.secondary}>
            Report it
          </a>
        </>
      }
    >
      <p>This page ran into a problem. Your documents and conversations are safe. Trying again usually fixes it.</p>
    </Loose>
  )
}
