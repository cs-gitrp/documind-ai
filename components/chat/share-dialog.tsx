'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, FileDown, FileText, Link2, Link2Off, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { createShareLink, downloadMarkdown, findShareLink, revokeShareLink, type ShareLinkInfo } from '@/lib/api'
import { useFeature } from '@/lib/features'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/** D3: export the conversation (Markdown, PDF) or share it through a read-only, revocable link. */
export function ShareButton({ sessionId }: { sessionId: string | null }) {
  const enabled = useFeature('share')
  const [open, setOpen] = useState(false)
  if (!enabled) return null
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        disabled={!sessionId}
        title={sessionId ? 'Export or share this conversation' : 'Ask a question first'}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
      >
        <Share2 className="size-4" /> <span className="hidden sm:inline">Share</span>
      </button>
      {sessionId && <ShareDialog sessionId={sessionId} open={open} onOpenChange={setOpen} />}
    </>
  )
}

function ShareDialog({ sessionId, open, onOpenChange }: { sessionId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [link, setLink] = useState<ShareLinkInfo | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const url = link ? `${window.location.origin}${link.path}` : ''

  useEffect(() => {
    if (!open) return
    setLink(undefined)
    findShareLink(sessionId).then(setLink).catch(() => setLink(null))
  }, [open, sessionId])

  const run = async (fn: () => Promise<void>, fail: string) => {
    setBusy(true)
    try {
      await fn()
    } catch {
      toast.error(fail)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Export or share</DialogTitle>
          <DialogDescription>Answers keep their numbered citations, with the cited passages listed under each one.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => run(() => downloadMarkdown(sessionId), 'Could not export the conversation')}
            disabled={busy}
            className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface"
          >
            <FileText className="size-4 text-muted-foreground" />
            <span>
              <span className="block font-medium">Markdown</span>
              <span className="block text-xs text-muted-foreground">.md file</span>
            </span>
          </button>
          <a
            href={`/print/${sessionId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm transition-colors hover:bg-surface"
          >
            <FileDown className="size-4 text-muted-foreground" />
            <span>
              <span className="block font-medium">PDF</span>
              <span className="block text-xs text-muted-foreground">print or save</span>
            </span>
          </a>
        </div>

        <div className="mt-2 rounded-lg border border-border p-3">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Link2 className="size-4 text-muted-foreground" /> Read-only link
          </p>
          {link === undefined ? (
            <div className="mt-3 h-9 animate-pulse rounded-md bg-muted" />
          ) : link ? (
            <>
              <div className="mt-3 flex gap-2">
                <input readOnly value={url} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-xs" aria-label="Share link" />
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(url)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 1500)
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground"
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <button
                onClick={() => run(async () => { await revokeShareLink(link.id); setLink(null); toast.success('Link turned off') }, 'Could not turn the link off')}
                disabled={busy}
                className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive"
              >
                <Link2Off className="size-3.5" /> Stop sharing
              </button>
            </>
          ) : (
            <button
              onClick={() => run(async () => setLink(await createShareLink(sessionId)), 'Could not create a link')}
              disabled={busy}
              className="mt-3 w-full rounded-md border border-border py-2 text-sm transition-colors hover:bg-surface"
            >
              Create a link
            </button>
          )}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Anyone with the link can read this conversation and its sources, not your other chats or files. It stops working
            when you turn it off, delete the chat, or after 7 days.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
