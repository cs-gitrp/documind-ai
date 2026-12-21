'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { getWebLookup, setWebLookup } from '@/lib/web-lookup'

/** C4: continue on the web when the document doesn't cover a question. */
export function WebLookupSetting() {
  const [on, setOn] = useState(true)
  useEffect(() => setOn(getWebLookup()), [])
  return (
    <div className="flex items-start justify-between gap-6 rounded-lg border border-border p-4">
      <div className="space-y-1">
        <p className="text-sm font-medium">Look it up on the web when my document doesn’t cover it</p>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          The answer from your document always comes first. If it can’t answer, DocuMind searches the web and shows what it
          finds separately, marked “From the web”, with every sentence checked against the page it cites. Only your
          question is sent to the search service, never your document.
        </p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-label="Look things up on the web"
        onClick={() => {
          setOn(!on)
          setWebLookup(!on)
        }}
        className={cn(
          'relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
          on ? 'bg-ink' : 'bg-muted-foreground/30',
        )}
      >
        <span className={cn('inline-block size-4 rounded-full bg-background shadow-soft transition-transform', on ? 'translate-x-[18px]' : 'translate-x-0.5')} />
      </button>
    </div>
  )
}
