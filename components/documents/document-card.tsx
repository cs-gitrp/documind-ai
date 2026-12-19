'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Columns2, Download, ExternalLink, GitCompareArrows, History, Info, MoreHorizontal, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { formatBytes, isDriveUrl, isNotionUrl, plural, timeAgo } from '@/lib/format'
import { getDownloadUrl, refreshNotionDocument } from '@/lib/api'
import { PrivacyBadge } from './privacy-dialog'
import { useWorkspace } from '@/lib/workspace'
import { useFeature } from '@/lib/features'
import { VersionsDialog, changesHref } from '@/components/versions/versions-dialog'
import { compareHref } from '@/components/compare/href'
import type { DocumentItem } from '@/lib/types'
import { FileBadge, Panel, StatusPill } from '@/components/shared/brand'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

/** Marks a shared sample document (read-only, available to every visitor). */
export function SampleBadge() {
  return (
    <span
      className="inline-flex items-center rounded-[4px] border border-border bg-surface px-1.5 py-px text-[10px] font-medium text-muted-foreground"
      title="Sample document, available to every visitor. It can't be renamed or deleted."
    >
      Sample
    </span>
  )
}

export interface DocumentHandlers {
  onOpenDetails: (d: DocumentItem) => void
  onRename: (d: DocumentItem) => void
  onDelete: (d: DocumentItem) => void
}

export function DocumentMenu({ doc, onOpenDetails, onRename, onDelete, className }: DocumentHandlers & { doc: DocumentItem; className?: string }) {
  const { refresh } = useWorkspace()
  const router = useRouter()
  const versionsOn = useFeature('versions')
  const compareOn = useFeature('compare')
  const [versionsOpen, setVersionsOpen] = useState(false)
  const updateFromNotion = async () => {
    const t = toast.loading('Checking Notion for changes…')
    try {
      const r = await refreshNotionDocument(doc.id)
      if (r.status === 'unchanged') toast.success('Already up to date with Notion', { id: t })
      else {
        toast.success('Updating from Notion', { id: t, description: 'It’s being read again; answers will use the new text.' })
        await refresh()
      }
    } catch (err) {
      toast.error('Couldn’t update from Notion', { id: t, description: err instanceof Error ? err.message : undefined })
    }
  }
  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          className,
        )}
        aria-label={`Actions for ${doc.filename}`}
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => onOpenDetails(doc)}>
          <Info className="size-4" /> Details
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => window.open(getDownloadUrl(doc, true), '_blank', 'noopener')}>
          <ExternalLink className="size-4" /> Open original
        </DropdownMenuItem>
        <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => window.open(getDownloadUrl(doc), '_blank', 'noopener')}>
          <Download className="size-4" /> Download
        </DropdownMenuItem>
        {compareOn && doc.status === 'indexed' && (
          <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push(compareHref(doc.id))}>
            <Columns2 className="size-4" /> Compare with…
          </DropdownMenuItem>
        )}
        {!doc.demo && doc.origin === 'notion' && doc.sourceUrl && (
          <DropdownMenuItem className="cursor-pointer gap-2" disabled={doc.status === 'processing'} onClick={updateFromNotion}>
            <RefreshCw className="size-4" /> Update from Notion
          </DropdownMenuItem>
        )}
        {!doc.demo && (
          <>
            <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => onRename(doc)}>
              <Pencil className="size-4" /> Rename
            </DropdownMenuItem>
            {versionsOn && doc.status === 'indexed' && (
              <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => setVersionsOpen(true)}>
                <History className="size-4" /> Versions…
              </DropdownMenuItem>
            )}
            {versionsOn && doc.previousId && (
              <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push(changesHref(doc.id))}>
                <GitCompareArrows className="size-4" /> See what changed
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" className="cursor-pointer gap-2" onClick={() => onDelete(doc)}>
              <Trash2 className="size-4" /> Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    {versionsOpen && <VersionsDialog doc={doc} open={versionsOpen} onOpenChange={setVersionsOpen} />}
    </>
  )
}

export function DocumentCard({ doc, ...handlers }: DocumentHandlers & { doc: DocumentItem }) {
  const ready = doc.status === 'indexed'
  return (
    <Panel interactive className="group flex flex-col overflow-hidden">
      <button className="absolute inset-0 z-[1] rounded-xl" onClick={() => handlers.onOpenDetails(doc)} aria-label={`Open details for ${doc.filename}`} />

      {/* Page preview built from the document's real opening text */}
      <div className="relative h-36 overflow-hidden border-b border-border bg-surface px-5 pt-5">
        <div className="relative mx-auto h-full max-w-[15rem] rounded-t-md border border-b-0 border-border bg-card px-4 pt-4 shadow-raised transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-translate-y-1.5">
          {doc.summary ? (
            <p className="line-clamp-6 text-[7.5px] leading-[1.55] text-muted-foreground/90 [text-wrap:pretty]">
              <span className="mb-1 block text-[9px] font-semibold leading-tight text-foreground/80">{doc.summary.split(/\s+/).slice(0, 7).join(' ')}</span>
              {doc.summary.split(/\s+/).slice(7).join(' ')}
            </p>
          ) : (
            <div className="space-y-1.5" aria-hidden="true">
              {[100, 92, 96, 70, 88].map((w, i) => (
                <span key={i} className={cn('block h-1 rounded-full bg-border', !ready && i === 1 && 'bg-highlight pulse-text')} style={{ width: `${w}%` }} />
              ))}
            </div>
          )}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-card to-transparent" />
        </div>
        <FileBadge filename={doc.filename} type={doc.fileType} size="sm" className="absolute bottom-3 left-3" />
      </div>

      <div className="flex items-start gap-2 p-4 pb-3.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium text-foreground" title={doc.filename}>
            {doc.filename}
          </h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {doc.demo ? <SampleBadge /> : <StatusPill status={doc.status} />}
            <span className="text-border">/</span>
            <span className="whitespace-nowrap tabular-nums">{ready ? `${plural(doc.pages, 'page')} · ${formatBytes(doc.sizeBytes)}` : doc.progress ?? formatBytes(doc.sizeBytes)}</span>
            {doc.sourceUrl ? (
              <span className="min-w-0 truncate" title={doc.sourceUrl}>
                {(() => {
                  try {
                    return isDriveUrl(doc.sourceUrl) ? 'Google Drive' : isNotionUrl(doc.sourceUrl) ? 'Notion' : new URL(doc.sourceUrl).hostname.replace(/^www\./, '')
                  } catch {
                    return 'web'
                  }
                })()}
              </span>
            ) : doc.origin === 'dropbox' ? (
              <span className="min-w-0 truncate">Dropbox</span>
            ) : doc.origin === 'telegram' ? (
              <span className="min-w-0 truncate" title="Sent to the DocuMind bot on Telegram">Telegram</span>
            ) : doc.origin === 'image' ? (
              <span className="min-w-0 truncate" title="A picture: its words read with OCR, plus an AI description of what it shows">
                Picture
              </span>
            ) : null}
            {ready && doc.language && (
              <span
                className="label-mono"
                title={`Written in ${languageName(doc.language)}: searched with a multilingual model, so you can ask in English or in ${languageName(doc.language)}`}
              >
                {doc.language.toUpperCase()}
              </span>
            )}
            {ready && <PrivacyBadge doc={doc} />}
            {ready && doc.ocrPages ? (
              <span className="label-mono" title={`${plural(doc.ocrPages, 'scanned page')} read with OCR`}>
                OCR
              </span>
            ) : null}
          </p>
        </div>
        <div className="relative z-[2] -mr-1.5 -mt-1 flex items-center">
          {ready && (
            <Link
              href={`/chat?docId=${doc.id}`}
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground opacity-0 transition hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
            >
              Ask <ArrowUpRight className="size-3.5" />
            </Link>
          )}
          <DocumentMenu doc={doc} {...handlers} className="size-7" />
        </div>
      </div>
    </Panel>
  )
}

export function DocumentRow({ doc, ...handlers }: DocumentHandlers & { doc: DocumentItem }) {
  const ready = doc.status === 'indexed'
  return (
    <div
      className="group relative grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-surface sm:grid-cols-[auto_1fr_110px_90px_100px_auto]"
    >
      <button className="absolute inset-0 rounded-xl" onClick={() => handlers.onOpenDetails(doc)} aria-label={`Open details for ${doc.filename}`} />
      <FileBadge filename={doc.filename} type={doc.fileType} size="sm" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{doc.filename}</p>
        <p className="truncate text-xs text-muted-foreground sm:hidden">
          {formatBytes(doc.sizeBytes)} · {timeAgo(doc.uploadedAt)}
        </p>
      </div>
      <span className="hidden sm:block">
        {doc.demo ? <SampleBadge /> : <StatusPill status={doc.status} />}
      </span>
      <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">
        {ready ? `${doc.pages}p · ${doc.chunks}c` : '·'}
      </span>
      <span className="hidden text-xs text-muted-foreground sm:block">{timeAgo(doc.uploadedAt)}</span>
      <div className="relative z-10 flex items-center gap-1">
        {ready && (
          <Link
            href={`/chat?docId=${doc.id}`}
            className="hidden rounded-lg px-2 py-1 text-xs font-medium text-foreground hover:bg-accent sm:inline-flex"
          >
            Ask
          </Link>
        )}
        <DocumentMenu doc={doc} {...handlers} />
      </div>
    </div>
  )
}


function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code
  } catch {
    return code
  }
}
