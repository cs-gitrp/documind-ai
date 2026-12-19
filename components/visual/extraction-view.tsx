'use client'

/**
 * A table across documents ("pull vendor, amount and due date from these invoices"). Rows arrive one by one while
 * the documents are read; each cell shows its value and the page it came from, and hovering the page shows the
 * passage. A cell the document doesn't state says so instead of guessing. Exports CSV and Markdown.
 */

import { Check, Copy, Download, FileText, TableProperties } from 'lucide-react'
import { toast } from 'sonner'
import type { ExtractionVisual } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useOpenSource } from '@/components/chat/source-viewer'

type Row = ExtractionVisual['rows'][number]
type CellData = Row['cells'][string]

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

export function toCsv(v: ExtractionVisual): string {
  const head = ['Document', ...v.fields]
  const lines = [head.map(csvCell).join(',')]
  for (const r of v.rows) lines.push([r.filename, ...v.fields.map((f) => r.cells[f]?.value ?? '')].map(csvCell).join(','))
  return lines.join('\n')
}

function toMarkdown(v: ExtractionVisual): string {
  const esc = (s: string) => s.replace(/\|/g, '/')
  return [
    `| Document | ${v.fields.map(esc).join(' | ')} |`,
    `|${'---|'.repeat(v.fields.length + 1)}`,
    ...v.rows.map((r) => `| ${esc(r.filename)} | ${v.fields.map((f) => esc(r.cells[f]?.value ?? 'not stated')).join(' | ')} |`),
  ].join('\n')
}

function Cell({ c, onOpen }: { c: CellData; onOpen?: (x: NonNullable<CellData>['cites'][number]) => void }) {
  if (!c) return <span className="text-[12.5px] italic text-muted-foreground/70">not stated</span>
  const pages = [...new Set(c.cites.map((x) => x.page))]
  return (
    <span className="group/cell relative inline-flex max-w-full flex-wrap items-baseline gap-x-1.5">
      <span className={cn('text-[13.5px] leading-snug', c.support === 'partial' && 'underline decoration-dotted decoration-muted-foreground underline-offset-4')}>
        {c.value}
      </span>
      {pages.length > 0 && (
        <button
          type="button"
          onClick={() => onOpen?.(c.cites[0])}
          title={onOpen ? 'See it on the page' : undefined}
          className={cn('rounded-[4px] bg-highlight px-1 font-mono text-[10px] font-semibold text-foreground outline-none', onOpen ? 'hover:bg-ink hover:text-ink-foreground' : 'cursor-help')}
        >
          p.{pages.join(',')}
        </button>
      )}
      {c.cites[0] && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-30 mt-1.5 hidden w-[min(22rem,80vw)] rounded-lg border border-border bg-popover p-3 text-left text-xs leading-relaxed text-popover-foreground shadow-float group-focus-within/cell:block group-hover/cell:block"
        >
          <span className="label-mono mb-1 block !text-foreground">
            Page {c.cites[0].page}
            {c.support === 'partial' && ' · partly supported'}
          </span>
          <span className="line-clamp-5 border-l-2 border-evidence pl-2 text-muted-foreground">{c.cites[0].text}</span>
        </span>
      )}
    </span>
  )
}

export function ExtractionView({ v }: { v: ExtractionVisual }) {
  const viewer = useOpenSource()
  const reading = v.done < v.total
  const stated = v.rows.reduce((n, r) => n + v.fields.filter((f) => r.cells[f]).length, 0)
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(v)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'documind-table.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <figure className="my-1">
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <figcaption className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
          <TableProperties className="size-4 text-muted-foreground" />
          <span className="font-medium">{v.title}</span>
          <span className="label-mono">
            {v.total} document{v.total === 1 ? '' : 's'} · {v.fields.length} column{v.fields.length === 1 ? '' : 's'}
          </span>
          {reading && <span className="ml-auto font-mono text-[11px] text-muted-foreground">reading {v.done + 1} of {v.total}</span>}
        </figcaption>
        {reading && (
          <div className="h-0.5 bg-muted">
            <div className="h-full bg-brand transition-[width] duration-500" style={{ width: `${(v.done / Math.max(v.total, 1)) * 100}%` }} />
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="bg-surface">
              <tr>
                <th className="sticky left-0 z-10 bg-surface px-3.5 py-2 text-xs font-medium text-muted-foreground">Document</th>
                {v.fields.map((f) => (
                  <th key={f} className="min-w-[9rem] px-3.5 py-2 text-xs font-medium text-muted-foreground">
                    {f}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.rows.map((r) => (
                <tr key={r.doc_id} className="border-t border-border animate-in fade-in-0 slide-in-from-top-1 duration-300">
                  <td className="sticky left-0 z-10 bg-card px-3.5 py-2.5 align-top">
                    <button
                      type="button"
                      disabled={!viewer?.canOpen(r.doc_id)}
                      onClick={() => viewer?.open({ docId: r.doc_id, page: 1 })}
                      className="inline-flex max-w-[8.5rem] items-center gap-1.5 text-left text-[13px] font-medium enabled:hover:underline sm:max-w-[14rem]"
                      title={viewer?.canOpen(r.doc_id) ? 'Open this document' : r.filename}
                    >
                      <FileText className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{r.filename}</span>
                    </button>
                    {r.error && <span className="mt-0.5 block text-[11px] text-muted-foreground">{r.error}</span>}
                  </td>
                  {v.fields.map((f) => (
                    <td key={f} className="px-3.5 py-2.5 align-top">
                      <Cell
                        c={r.cells[f]}
                        onOpen={viewer?.canOpen(r.doc_id) ? (x) => viewer.open({ docId: r.doc_id, page: x.page, chunkId: x.chunk_id }) : undefined}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              {v.pending.map((p) => (
                <tr key={p.doc_id} className="border-t border-border">
                  <td className="sticky left-0 z-10 bg-card px-3.5 py-2.5 align-top">
                    <span className="inline-flex max-w-[8.5rem] items-center gap-1.5 text-[13px] text-muted-foreground sm:max-w-[14rem]">
                      <FileText className="size-3.5 shrink-0" />
                      <span className="truncate">{p.filename}</span>
                    </span>
                  </td>
                  {v.fields.map((f) => (
                    <td key={f} className="px-3.5 py-2.5">
                      <span className="block h-3.5 w-24 animate-pulse rounded bg-muted" />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
        {!reading && (
          <span className="mr-2 inline-flex items-center gap-1" title="Each value was checked against the passage it cites">
            <Check className="size-3.5 text-success" /> {stated} of {v.rows.length * v.fields.length} cells stated and checked
          </span>
        )}
        <button onClick={download} disabled={reading} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground disabled:opacity-50">
          <Download className="size-3.5" /> CSV
        </button>
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(toMarkdown(v))
            toast.success('Table copied as Markdown')
          }}
          disabled={reading}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <Copy className="size-3.5" /> Markdown
        </button>
      </div>
    </figure>
  )
}
