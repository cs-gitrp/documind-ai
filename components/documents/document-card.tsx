'use client'

import { useKeptUntil } from '@/lib/features'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Check, Columns2, Download, ExternalLink, GitCompareArrows, History, MessageSquareText, MoreHorizontal, Pencil, RefreshCw, Trash2 } from 'lucide-react'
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
import { FileBadge } from '@/components/shared/brand'
import { Cover, titleOf } from './cover'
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

/** A document's actions. Its details need no item: the card opens them. In the open details (`inSheet`) the big Ask
 *  button is right there, so the menu leaves it out. */
export function DocumentMenu({ doc, onRename, onDelete, className, inSheet = false }: DocumentHandlers & { doc: DocumentItem; className?: string; inSheet?: boolean }) {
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
        {!inSheet && doc.status === 'indexed' && (
          <DropdownMenuItem className="cursor-pointer gap-2" onClick={() => router.push(`/chat?docId=${doc.id}`)}>
            <MessageSquareText className="size-4" /> Ask this document
          </DropdownMenuItem>
        )}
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

/** Where a document came from, when it wasn't simply uploaded. */
function originOf(doc: DocumentItem): string | null {
  if (doc.sourceUrl) {
    try {
      return isDriveUrl(doc.sourceUrl) ? 'Google Drive' : isNotionUrl(doc.sourceUrl) ? 'Notion' : new URL(doc.sourceUrl).hostname.replace(/^www\./, '')
    } catch {
      return 'web'
    }
  }
  return ({ dropbox: 'Dropbox', telegram: 'Telegram', image: 'Picture' } as Record<string, string>)[doc.origin ?? ''] ?? null
}

function Meta({ doc }: { doc: DocumentItem }) {
  const from = originOf(doc)
  if (doc.status !== 'indexed')
    return <span className={doc.status === 'processing' ? 'text-evidence pulse-text' : 'text-destructive'}>{doc.status === 'processing' ? doc.progress ?? 'Being read…' : 'Could not be read'}</span>
  return (
    <>
      <span className="whitespace-nowrap tabular-nums">{plural(doc.pages, 'page')}</span>
      {doc.demo ? <SampleBadge /> : from && <span className="min-w-0 truncate" title={doc.sourceUrl}>{from}</span>}
      {doc.language && (
        <span className="label-mono" title={`Written in ${languageName(doc.language)}: searched with a multilingual model, so you can ask in English or in ${languageName(doc.language)}`}>
          {doc.language.toUpperCase()}
        </span>
      )}
      {doc.ocrPages ? (
        <span className="label-mono" title={`${plural(doc.ocrPages, 'scanned page')} read with OCR`}>
          OCR
        </span>
      ) : null}
      <PrivacyBadge doc={doc} />
    </>
  )
}

function PickDot({ on, onPick, label, className }: { on: boolean; onPick: () => void; label: string; className?: string }) {
  return (
    <button
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onPick()
      }}
      className={cn('flex size-6 items-center justify-center rounded-full border transition', on ? 'border-brand bg-brand text-brand-foreground' : 'border-black/25 bg-white/85 text-transparent hover:text-black/60', className)}
    >
      <Check className="size-3.5" strokeWidth={3} />
    </button>
  )
}

/** A document as its own first page. */
export function CoverCard({ doc, picked, picking, onPick, ...handlers }: DocumentHandlers & { doc: DocumentItem; picked: boolean; picking: boolean; onPick: () => void }) {
  return (
    <article className="group relative">
      <div className="relative">
        <button className="block w-full cursor-pointer rounded-sm" onClick={() => handlers.onOpenDetails(doc)} aria-label={`Open ${doc.filename}`}>
          <Cover doc={doc} className={cn('sheet-lift', picked && 'cover-on ring-2 ring-brand ring-offset-4 ring-offset-background')} />
        </button>
        <PickDot on={picked} onPick={onPick} label={`Pick ${doc.filename}`} className={cn('absolute right-2.5 top-2.5', !picked && !picking && '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100')} />
        {doc.status === 'indexed' && (
          <Link
            href={`/chat?docId=${doc.id}`}
            className="absolute bottom-3 right-3 inline-flex h-8 translate-y-1 items-center gap-1 rounded-full bg-[#1d1b18] px-3 text-[13px] font-medium text-white opacity-0 shadow-raised transition duration-300 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100"
          >
            Ask <ArrowUpRight className="size-3.5" />
          </Link>
        )}
      </div>
      <div className="mt-4 flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] font-medium" title={doc.filename}>
            {titleOf(doc.filename)}
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
            <Meta doc={doc} />
          </p>
        </div>
        <DocumentMenu doc={doc} {...handlers} className="-mr-1.5 -mt-1 size-7" />
      </div>
    </article>
  )
}

export function DocumentRow({ doc, picked, onPick, ...handlers }: DocumentHandlers & { doc: DocumentItem; picked: boolean; onPick: () => void }) {
  const kept = useKeptUntil(doc.demo ? undefined : doc.uploadedAt)
  return (
    <div className={cn('group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-5 py-3 transition-colors sm:grid-cols-[auto_minmax(0,1fr)_6rem_7rem_auto]', picked && 'bg-brand-soft')}>
      <button className="absolute inset-0 cursor-pointer" onClick={() => handlers.onOpenDetails(doc)} aria-label={`Open ${doc.filename}`} />
      <span className="relative flex items-center gap-4">
        <PickDot on={picked} onPick={onPick} label={`Pick ${doc.filename}`} className={picked ? '' : 'border-border bg-transparent hover:!text-muted-foreground'} />
        <FileBadge filename={doc.filename} type={doc.fileType} size="sm" className="pointer-events-none transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110" />
      </span>
      <div className="pointer-events-none min-w-0">
        <p className="truncate text-[16px] font-medium transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:translate-x-1.5 group-hover:text-brand">{doc.filename}</p>
        <p className="pointer-events-auto relative mt-0.5 flex w-fit max-w-full flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
          <Meta doc={doc} />
        </p>
      </div>
      <span className="pointer-events-none hidden text-right text-[13px] tabular-nums text-muted-foreground sm:block">{formatBytes(doc.sizeBytes)}</span>
      <span className="pointer-events-none hidden text-right text-[13px] text-muted-foreground sm:block">{kept && kept.left <= 2 ? <span className="text-warning">{kept.left <= 1 ? 'Goes tomorrow' : `Goes ${kept.day}`}</span> : timeAgo(doc.uploadedAt)}</span>
      <div className="relative flex items-center gap-1">
        {doc.status === 'indexed' && (
          <Link href={`/chat?docId=${doc.id}`} className="hidden h-8 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex">
            Ask <ArrowUpRight className="size-3.5" />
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
