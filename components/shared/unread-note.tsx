'use client'

import { useState } from 'react'
import { CircleAlert, Loader2, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { createArtifact } from '@/lib/api'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Says that a generated view is incomplete because the free models were busy, with a way to make it again. */
export function UnreadNote({ docId, kind, missed, of, params, what = 'document', onStarted, className }: {
  docId: string
  kind: string
  missed: number
  of: number
  /** what it was made with, when that's more than the document (a comparison) */
  params?: Record<string, string>
  what?: 'document' | 'comparison'
  onStarted: () => void
  className?: string
}) {
  const [starting, setStarting] = useState(false)
  const again = async () => {
    setStarting(true)
    try {
      await createArtifact(docId, kind, true, params)
      onStarted()
    } catch (e) {
      toast.error('Couldn’t read it again', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setStarting(false)
    }
  }
  return (
    <div role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-[13px] leading-relaxed', className)}>
      <CircleAlert className="size-4 shrink-0 text-warning" />
      <span className="min-w-0 flex-1 basis-52">
        This isn’t complete: the AI models were busy, so {missed} of the {what}’s {plural(of, 'part')} couldn’t be read.
      </span>
      <button
        onClick={again}
        disabled={starting}
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium hover:bg-muted disabled:opacity-50"
      >
        {starting ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} Read again
      </button>
    </div>
  )
}
