'use client'

import { Calculator, FileQuestion, Loader2, RotateCcw, ScanText, ShieldAlert, ShieldCheck, Split, X } from 'lucide-react'
import { useArtifact } from '@/lib/use-artifact'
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
  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <ShieldAlert className="size-4 text-muted-foreground" />
        <p className="font-medium">Check {filename}</p>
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
                    <ShieldCheck className="size-6 text-success" />
                    <p className="font-medium">No contradictions or gaps found</p>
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
                  Checked {stats.passages} passages: totals and counts by arithmetic, references against the document’s sections
                  {stats.statements_checked
                    ? `, and ${stats.candidates} pairs of similar statements confirmed by the language model.`
                    : '. Statements couldn’t be compared right now (the language model was busy); try again later for those.'}
                </p>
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
            <Loader2 className="size-5 animate-spin" />
            <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Checking the document…' : 'Checking the document…'}</p>
          </div>
        )}
      </div>
    </div>
  )
}
