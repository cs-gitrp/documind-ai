'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, CircleDashed, ClipboardCopy, FileStack, RotateCcw, ScanText, X } from 'lucide-react'
import { toast } from 'sonner'
import { Leafing } from '@/components/shared/leafing'
import { titleOf } from '@/components/documents/cover'
import { listTemplates } from '@/lib/api'
import { useArtifact } from '@/lib/use-artifact'
import type { TemplateData, TemplateInfo } from '@/lib/types'
import { useOpenSource } from '@/components/chat/source-viewer'

function Filled({ docId, template, onBack }: { docId: string; template: TemplateInfo; onBack: () => void }) {
  const { state, retry } = useArtifact<TemplateData>(docId, 'template', true, { template: template.id })
  const viewer = useOpenSource()

  const copy = async (md: string) => {
    try {
      await navigator.clipboard.writeText(md)
      toast.success('Copied as Markdown')
    } catch {
      toast.error('Could not copy: the browser blocked the clipboard.')
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Templates
        </button>
        <h3 className="font-medium">{template.title}</h3>
        {state.status === 'ready' && (
          <button
            onClick={() => copy(state.artifact.payload.markdown)}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted"
          >
            <ClipboardCopy className="size-3.5" /> Copy as Markdown
          </button>
        )}
      </div>
      {state.status === 'ready' ? (
        <div className="space-y-5">
          {state.artifact.payload.sections.map((s) => (
            <section key={s.id}>
              <h4 className="label-mono mb-1.5">{s.title}</h4>
              {s.status === 'found' ? (
                <ul className="space-y-1.5">
                  {s.items.map((it, i) => (
                    <li key={i} className="rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed">
                      {it.text}
                      <span className="ml-1.5 inline-flex flex-wrap gap-1 align-middle text-xs text-muted-foreground">
                        {/* one chip per page: two passages on the same page read as a duplicate */}
                        {it.cites.filter((c, j) => it.cites.findIndex((d) => d.page === c.page) === j).map((c) =>
                          viewer ? (
                            <button key={c.chunk_id} onClick={() => viewer.open({ page: c.page, chunkId: c.chunk_id })} className="inline-flex items-center gap-0.5 rounded px-1 hover:bg-muted hover:text-foreground">
                              <ScanText className="size-3" /> p.{c.page}
                            </button>
                          ) : (
                            <span key={c.chunk_id}>p.{c.page}</span>
                          ),
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
                  <CircleDashed className="size-3.5 shrink-0" />
                  {s.status === 'not_found' ? 'Not found in this document.' : 'Couldn’t be checked right now (the language model was busy). Try again later.'}
                </p>
              )}
            </section>
          ))}
          <p className="text-center text-[11px] text-muted-foreground">
            Each section searched the document for its own question. Every point cites its passage and was checked against it; a section the
            document doesn’t cover is left empty, never filled in.
          </p>
        </div>
      ) : state.status === 'failed' ? (
        <div className="flex flex-col items-center gap-3 pt-12 text-center text-sm text-muted-foreground">
          <p>{state.message}</p>
          <button onClick={retry} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-foreground hover:bg-muted">
            <RotateCcw className="size-3.5" /> Try again
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 pt-12 text-sm text-muted-foreground" aria-live="polite">
          <Leafing />
          <p>{state.status === 'working' ? state.artifact.progress?.message ?? 'Filling the template…' : 'Filling the template…'}</p>
        </div>
      )}
    </div>
  )
}

/** D2: one-click structured jobs (contract review, paper digest, meeting notes → actions, policy summary). */
export function TemplatesPanel({ docId, filename, onClose }: { docId: string; filename: string; onClose: () => void }) {
  const [list, setList] = useState<TemplateInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [chosen, setChosen] = useState<TemplateInfo | null>(null)

  useEffect(() => {
    listTemplates()
      .then(setList)
      .catch(() => setError('Could not load the templates.'))
  }, [])

  return (
    <div className="flex h-full flex-col bg-background">
      <div className="flex items-center gap-3 px-6 pb-3 pt-6 sm:px-8 [&>svg]:hidden">
        <FileStack className="size-4 text-muted-foreground" />
        <p className="min-w-0 truncate font-display text-[1.6rem]">Templates for <span className="text-muted-foreground">{titleOf(filename)}</span></p>
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close templates">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        {chosen ? (
          <Filled docId={docId} template={chosen} onBack={() => setChosen(null)} />
        ) : list ? (
          <div className="mx-auto grid max-w-2xl gap-3 sm:grid-cols-2">
            {list.map((t) => (
              <button key={t.id} onClick={() => setChosen(t)} className="rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-foreground/30 hover:bg-muted/50">
                <p className="font-medium">{t.title}</p>
                <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{t.description}</p>
                {t.for && <p className="mt-2 text-xs text-muted-foreground">For {t.for}</p>}
                <p className="label-mono mt-3 leading-relaxed">{t.sections.join(' · ')}</p>
              </button>
            ))}
          </div>
        ) : error ? (
          <p className="pt-16 text-center text-sm text-muted-foreground">{error}</p>
        ) : (
          <div className="flex justify-center pt-16">
            <Leafing />
          </div>
        )}
      </div>
    </div>
  )
}
