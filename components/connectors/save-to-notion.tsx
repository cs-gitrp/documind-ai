'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { ArrowUpRight, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createNotionPage, getConnectors } from '@/lib/api'
import type { ChatMessage } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { btn } from '@/components/shared/brand'
import { AppIcon } from './app-icon'

/* Whether this browser's owner can save to Notion: connected, and "Save an answer as a page" not switched off. */
let state: { ready: boolean; connected: boolean } = { ready: false, connected: false }
let loaded = false
const subs = new Set<() => void>()

export function refreshNotionState() {
  getConnectors().then((d) => {
    const n = d?.connectors.find((c) => c.id === 'notion')
    state = {
      ready: Boolean(d?.available && n?.connected && n.rules?.create !== 'off'),
      connected: Boolean(d?.available && n?.connected),
    }
    subs.forEach((f) => f())
  })
}

/** Whether this browser's owner has Notion connected (the chat shows its Notion switch then). */
export function useNotionConnected(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      if (!loaded) {
        loaded = true
        refreshNotionState()
      }
      return () => subs.delete(f)
    },
    () => state.connected,
    () => false,
  )
}

const CHAT_KEY = 'documind_notion_in_chat'
/** The composer's switch: may this browser's chats look in Notion? On by default; saved in this browser. */
export function getNotionInChat(): boolean {
  if (typeof window === 'undefined') return true
  return localStorage.getItem(CHAT_KEY) !== 'off'
}
export function setNotionInChat(on: boolean) {
  localStorage.setItem(CHAT_KEY, on ? 'on' : 'off')
}

export function useNotionReady(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      if (!loaded) {
        loaded = true
        refreshNotionState()
      }
      return () => subs.delete(f)
    },
    () => state.ready,
    () => false,
  )
}

/** The answer as Notion markdown: its text, then the passages it cites, so the page stands on its own. */
function pageMarkdown(message: ChatMessage): string {
  const body = message.content.replace(/\n{3,}/g, '\n\n').trim()
  const srcs = message.sources ?? []
  if (!srcs.length) return body
  const list = srcs.map((s, i) => `${i + 1}. ${s.filename}, page ${s.page}: “${s.text.replace(/\s+/g, ' ').slice(0, 220)}…”`)
  return `${body}\n\n---\n\n## Sources\n\n${list.join('\n')}\n\n*Saved from DocuMind.*`
}

function defaultTitle(message: ChatMessage): string {
  const doc = message.sources?.[0]?.filename?.replace(/\.[a-z0-9]+$/i, '')
  const first = message.content.replace(/[#*_`>\[\]]/g, '').split(/(?<=[.!?])\s/)[0]?.trim() ?? ''
  return (first.length > 8 && first.length < 90 ? first : doc ? `Notes on ${doc}` : 'From DocuMind').slice(0, 120)
}

/**
 * Connectors, an act with "Ask first": the preview is the approval. Nothing reaches Notion until the person presses
 * Create page; they can edit the title and the content first.
 */
export function SaveToNotionDialog({ message, open, onOpenChange }: { message: ChatMessage; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) {
      setTitle(defaultTitle(message))
      setContent(pageMarkdown(message))
    }
  }, [open, message])

  const approve = async () => {
    setBusy(true)
    try {
      const made = await createNotionPage(title.trim() || 'From DocuMind', content)
      onOpenChange(false)
      toast.success('Saved to Notion', {
        description: made.title,
        action: made.url ? { label: 'Open', onClick: () => window.open(made.url!, '_blank', 'noopener') } : undefined,
      })
    } catch (err) {
      toast.error('Notion didn’t create the page', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <div className="flex items-center gap-3">
          <AppIcon id="notion" size="sm" />
          <div>
            <DialogTitle className="text-base font-semibold">Save to Notion</DialogTitle>
            <DialogDescription className="text-xs">A new private page in your workspace. Check it before it’s sent.</DialogDescription>
          </div>
        </div>
        <label className="mt-2 block text-xs font-medium text-muted-foreground" htmlFor="notion-title">
          Title
        </label>
        <input
          id="notion-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          className="h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm"
        />
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="notion-content">
          Content
        </label>
        <textarea
          id="notion-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={10}
          className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2 font-mono text-xs leading-relaxed outline-none focus-visible:border-ink/40"
        />
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" /> This is the only way DocuMind writes to Notion: your click, on this preview.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => onOpenChange(false)} disabled={busy} className={btn.secondary}>
            Cancel
          </button>
          <button onClick={approve} disabled={busy || !content.trim()} className={cn(btn.accent)}>
            {busy ? <Loader2 className="animate-spin" /> : <ArrowUpRight />} Create page
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
