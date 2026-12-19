'use client'

import { useState } from 'react'
import { Calculator, FileQuestion, Loader2, RotateCcw, ScanText, ShieldAlert, ShieldCheck, Split, X } from 'lucide-react'
import { toast } from 'sonner'
import { Leafing } from '@/components/shared/leafing'
import { titleOf } from '@/components/documents/cover'
import { createArtifact } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import { plural } from '@/lib/format'
import type { ConsistencyData } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'

const KIND = {
  statements: { title: 'Statements that disagree', icon: Split },
  numbers: { title: 'Numbers that don’t add up', icon: Calculator },
  gap: { title: 'Missing sections', icon: FileQuestion },
} as const

/** R3: contradictions, numbers that don't add up, and references to sections the document doesn't contain. */
export function ConsistencyPanel({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  const { state, retry } = useArtifact<ConsistencyData>(docId, 'consistency', true)
  const viewer = useOpenSource()
  const [starting, setStarting] = useState(false)
  const again = async () => {
    setStarting(true)
    try {
      await createArtifact<ConsistencyData>(docId, 'consistency', true)
      retry()
    } catch (e) {
      toast.error('Couldn’t check again', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setStarting(false)
    }
  }
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <ShieldAlert className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Check <span className="text-muted-foreground">{titleOf(filename)}</span></p>
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close the check">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        {state.status === 'ready' ? (
          (() => {
            const { findings, stats } = state.artifact.payload
            const groups = (['statements', 'numbers', 'gap'] as const).map((k) => ({ k, items: findings.filter((f) => f.kind === k) })).filter((g) => g.items.length)
            return (
              <div className="mx-auto max-w-2xl space-y-6">
                {!findings.length && (
                  <div className="flex flex-col items-center gap-2 pt-10 text-center">
                    {stats.statements_checked ? <ShieldCheck className="size-6 text-success" /> : <ShieldAlert className="size-6 text-warning" />}
                    <p className="font-medium">{stats.statements_checked ? 'No contradictions or gaps found' : 'Nothing found so far, but the check isn’t complete'}</p>
                  </div>
                )}
                {groups.map(({ k, items }) => {
                  const Icon = KIND[k].icon
                  return (
                    <section key={k}>
                      <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                        <Icon className="size-4 text-muted-foreground" /> {KIND[k].title} · {items.length}
                      </h3>
                      <ul className="space-y-2">
                        {items.map((f, i) => (
                          <li key={i} className="rounded-lg border border-border bg-card p-3 text-sm">
                            <p className="font-medium leading-snug">{f.summary}</p>
                            <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{f.detail}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                              {f.cites.map((c, j) =>
                                viewer ? (
                                  <button key={j} onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted hover:text-foreground">
                                    <ScanText className="size-3.5" /> Page {c.page}
                                  </button>
                                ) : (
                                  <span key={j} className="px-1.5">Page {c.page}</span>
                                ),
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )
                })}
                <p className="text-center text-[11px] text-muted-foreground">
                  Checked {plural(stats.passages, 'passage')}: totals and counts by arithmetic, references against the document’s sections
                  {stats.statements_checked
                    ? `, and ${plural(stats.candidates, 'pair')} of similar statements by the language model.`
                    : `. The language model was busy and checked ${stats.checked ?? 0} of ${plural(stats.candidates, 'pair')} of similar statements.`}
                </p>
                {!stats.statements_checked && (
                  <button
                    onClick={again}
                    disabled={starting}
                    className="mx-auto flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
                  >
                    {starting ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} Check again
                  </button>
                )}
              </div>
            )
          })()
        ) : state.status === 'failed' ? (
          <div className="flex flex-col items-center gap-3 pt-16 text-center text-sm text-muted-foreground">
            <p>{state.message}</p>
            <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-foreground hover:bg-muted">
              <RotateCcw className="size-3.5" /> Try again
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 pt-16 text-sm text-muted-foreground" aria-live="polite">
            <Leafing />
            <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Checking the document…' : 'Checking the document…'}</p>
          </div>
        )}
      </div>
    </div>
  )
}
