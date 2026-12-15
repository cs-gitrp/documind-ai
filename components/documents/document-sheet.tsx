'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CircleAlert, Copy, Download, ExternalLink, FlaskConical, MessagesSquare, Pencil, ScanText, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { FileBadge, StatusPill, btn } from '@/components/shared/brand'
import { cn } from '@/lib/utils'
import { getDownloadUrl, getEvalSummary } from '@/lib/api'
import { formatBytes, isDriveUrl, isNotionUrl, pct, plural } from '@/lib/format'
import type { DocumentItem, EvalSummary } from '@/lib/types'

export function DocumentSheet({
  doc,
  open,
  onOpenChange,
  onRename,
  onDelete,
}: {
  doc: DocumentItem | null
  open: boolean
  onOpenChange: (o: boolean) => void
  onRename: (d: DocumentItem) => void
  onDelete: (d: DocumentItem) => void
}) {
  const [evalSummary, setEvalSummary] = useState<EvalSummary | null | undefined>(undefined)

  useEffect(() => {
    if (!open || !doc) return
    setEvalSummary(undefined)
    getEvalSummary(doc.id).then(setEvalSummary)
  }, [open, doc])

  if (!doc) return null
  const ready = doc.status === 'indexed'
  const chunksPerPage = doc.pages ? doc.chunks / doc.pages : 0

  const stats = [
    { label: 'Pages', value: doc.pages || '·' },
    { label: 'Chunks', value: doc.chunks || '·' },
    { label: 'Size', value: formatBytes(doc.sizeBytes) },
    { label: 'Uploaded', value: doc.uploadedAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) },
  ]

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto scrollbar-thin">
        <div className="relative shrink-0 overflow-hidden border-b border-border px-6 pb-6 pt-8">
          
          <div className="relative flex items-start gap-4">
            <FileBadge filename={doc.filename} type={doc.fileType} size="lg" />
            <div className="min-w-0 pr-8">
              <SheetTitle className="break-words text-lg">{doc.filename}</SheetTitle>
              <SheetDescription className="mt-1.5 flex items-center gap-2">
                <StatusPill status={doc.status} />
                <span className="uppercase tracking-wide text-xs">{doc.fileType}</span>
              </SheetDescription>
            </div>
          </div>
          {ready && (
            <Link
              href={`/chat?docId=${doc.id}`}
              className={cn(btn.primary, "relative mt-5 w-full")}
            >
              <MessagesSquare className="size-4" /> Ask this document
            </Link>
          )}
          {doc.sourceUrl && (
            <p className="relative mt-4 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              Imported from
              <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" className="inline-flex min-w-0 items-center gap-1 text-foreground hover:underline" title={doc.sourceUrl}>
                <span className="truncate">{isDriveUrl(doc.sourceUrl) ? 'Google Drive' : isNotionUrl(doc.sourceUrl) ? 'Notion' : doc.sourceUrl.replace(/^https?:\/\//, '')}</span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
            </p>
          )}
          {!doc.sourceUrl && doc.origin === 'dropbox' && (
            <p className="relative mt-4 text-xs text-muted-foreground">Imported from Dropbox</p>
          )}
          {doc.status === 'processing' && doc.progress && (
            <p className="relative mt-4 text-sm text-muted-foreground pulse-text">{doc.progress}</p>
          )}
          {(doc.status === 'failed' || doc.status === 'error') && (
            <p className="relative mt-4 flex items-start gap-2 text-sm text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" /> {doc.error ?? 'This document could not be read.'}
            </p>
          )}
          {ready && doc.ocrPages ? (
            <div className="relative mt-4 flex items-start gap-2 rounded-xl border border-border bg-surface/60 p-3 text-xs leading-relaxed text-muted-foreground">
              <ScanText className="mt-0.5 size-4 shrink-0" />
              <p>
                {plural(doc.ocrPages, 'scanned page')} read with OCR (text only: charts and figures on scanned pages aren’t described yet).
                {doc.ocrSkippedPages ? ` ${plural(doc.ocrSkippedPages, 'more scanned page')} went over the OCR limit and weren’t read.` : ''}
              </p>
            </div>
          ) : null}
        </div>

        <div className="space-y-6 px-6 py-6">
          <section>
            <h3 className="mb-3 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">What indexing produced</h3>
            <div className="grid grid-cols-2 gap-2">
              {stats.map((s) => (
                <div key={s.label} className="rounded-xl border border-border bg-surface/60 p-3">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">{s.value}</p>
                </div>
              ))}
            </div>
            {ready && doc.pages > 0 && (
              <div className="mt-3 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Chunk density</span>
                  <span className="tabular-nums">{chunksPerPage.toFixed(1)} chunks / page</span>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Every chunk is searchable two ways: by meaning (FAISS vectors) and by keyword (BM25).
                </p>
              </div>
            )}
          </section>

          {doc.summary && (
            <section>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Opening text</h3>
              <blockquote className="border-l-2 border-evidence pl-4 text-sm leading-relaxed text-muted-foreground">
                {doc.summary}
              </blockquote>
            </section>
          )}

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">
              <FlaskConical className="size-3.5" /> Retrieval quality
            </h3>
            {evalSummary === undefined ? (
              <div className="h-16 animate-pulse rounded-xl bg-muted" />
            ) : evalSummary ? (
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Hit@5', value: pct(evalSummary.hit_rate_at_k) },
                  { label: 'MRR', value: evalSummary.mrr.toFixed(2) },
                  { label: 'Faithful', value: pct(evalSummary.faithfulness_score) },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl border border-border bg-surface/60 p-3 text-center">
                    <p className="font-display text-xl tabular-nums">{m.value}</p>
                    <p className="text-[11px] text-muted-foreground">{m.label}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                Not evaluated yet. The backend eval pipeline (golden questions + LLM judge) reports Hit@5, MRR and faithfulness per document.
              </p>
            )}
          </section>

          <section className="space-y-1">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground">Actions</h3>
            {[
              { icon: ExternalLink, label: 'Open original', run: () => window.open(getDownloadUrl(doc, true), '_blank', 'noopener') },
              { icon: Download, label: 'Download', run: () => window.open(getDownloadUrl(doc), '_blank', 'noopener') },
              ...(doc.demo ? [] : [{ icon: Pencil, label: 'Rename', run: () => onRename(doc) }]),
              {
                icon: Copy,
                label: 'Copy document ID',
                run: () => navigator.clipboard.writeText(doc.id).then(() => toast.success('ID copied')),
              },
            ].map((a) => (
              <button
                key={a.label}
                onClick={a.run}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <a.icon className="size-4 text-muted-foreground" /> {a.label}
              </button>
            ))}
            {!doc.demo && (
            <button
              onClick={() => onDelete(doc)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
            >
              <Trash2 className="size-4" /> Delete document
            </button>
            )}
          </section>

          <p className="font-mono text-[10px] text-muted-foreground/70">{doc.id}</p>
        </div>
      </SheetContent>
    </Sheet>
  )
}
