'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { ArrowUpRight, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createNotionPage, createTask, getConnectors } from '@/lib/api'
import type { ChatMessage } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { btn } from '@/components/shared/brand'
import { AppIcon } from './app-icon'
import { TaskTargetFields, useTaskTargets } from './task-targets'

/* Where this browser's owner can save an answer: each connected app whose create rule isn't switched off. */
export type SaveTarget = 'notion' | 'linear' | 'atlassian' | 'github'
const CREATE_RULE: Record<SaveTarget, string> = { notion: 'create', linear: 'save_issue', atlassian: 'createJiraIssue', github: 'issue' }
export const SAVE_NAME: Record<SaveTarget, string> = { notion: 'Notion', linear: 'Linear', atlassian: 'Jira', github: 'GitHub' }
const SAVE_AS: Record<SaveTarget, string> = { notion: 'a new page', linear: 'a new issue', atlassian: 'a new task', github: 'a new issue' }
let state: { ready: boolean; connected: boolean; targets: SaveTarget[] } = { ready: false, connected: false, targets: [] }
let loaded = false
const subs = new Set<() => void>()

export function refreshNotionState() {
  getConnectors().then((d) => {
    const n = d?.connectors.find((c) => c.id === 'notion')
    const targets = (Object.keys(CREATE_RULE) as SaveTarget[]).filter((id) => {
      const c = d?.connectors.find((x) => x.id === id)
      return Boolean(d?.available && c?.connected && c.rules?.[CREATE_RULE[id]] !== 'off')
    })
    state = {
      ready: Boolean(d?.available && n?.connected && n.rules?.create !== 'off'),
      connected: Boolean(d?.available && n?.connected),
      targets,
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

const NO_TARGETS: SaveTarget[] = []
/** The apps an answer can be saved to, in a stable order (Notion, Linear, Jira). */
export function useSaveTargets(): SaveTarget[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      if (!loaded) {
        loaded = true
        refreshNotionState()
      }
      return () => subs.delete(f)
    },
    () => state.targets,
    () => NO_TARGETS,
  )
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
 * Connectors, an act with "Ask first": the preview is the approval. Nothing reaches the app until the person presses
 * Create; they can pick the app (Notion page, Linear issue, Jira task) and edit the title and the content first.
 */
export function SaveAnswerDialog({
  message,
  targets,
  open,
  onOpenChange,
  title: suggested,
}: {
  message: ChatMessage
  targets: SaveTarget[]
  open: boolean
  onOpenChange: (o: boolean) => void
  /** a title to start from (a generated page's own), instead of one taken from the text */
  title?: string
}) {
  const [app, setApp] = useState<SaveTarget>(targets[0] ?? 'notion')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [busy, setBusy] = useState(false)
  const t = useTaskTargets(app, open)

  useEffect(() => {
    if (open) {
      setApp((a) => (targets.includes(a) ? a : targets[0] ?? 'notion'))
      setTitle(suggested || defaultTitle(message))
      setContent(pageMarkdown(message))
    }
  }, [open, message, targets, suggested])

  const approve = async () => {
    setBusy(true)
    const name = SAVE_NAME[app]
    try {
      let url: string | null = null
      let label = ''
      if (app === 'notion') {
        const made = await createNotionPage(title.trim() || 'From DocuMind', content)
        url = made.url
        label = made.title
      } else {
        const made = await createTask(app, { title: (title.trim() || 'From DocuMind').slice(0, 250), description: content.slice(0, 20000), ...t.body })
        url = made.url
        label = made.key ?? title
      }
      onOpenChange(false)
      toast.success(`Saved to ${name}`, {
        description: label,
        action: url ? { label: 'Open', onClick: () => window.open(url!, '_blank', 'noopener') } : undefined,
      })
    } catch (err) {
      toast.error(`${name} didn’t save it`, { description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <div className="flex items-center gap-3">
          <AppIcon id={app} size="sm" />
          <div>
            <DialogTitle className="text-base font-semibold">Save to {SAVE_NAME[app]}</DialogTitle>
            <DialogDescription className="text-xs">
              As {SAVE_AS[app]}{app === 'notion' ? ', private in your workspace' : ''}. Check it before it’s sent.
            </DialogDescription>
          </div>
        </div>
        {targets.length > 1 && (
          <div role="radiogroup" aria-label="Save to" className={cn('grid gap-2', targets.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : targets.length > 2 ? 'grid-cols-3' : 'grid-cols-2')}>
            {targets.map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={app === a}
                onClick={() => setApp(a)}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-2.5 text-left text-sm font-medium transition-colors',
                  app === a ? 'border-ink bg-card shadow-soft' : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                <AppIcon id={a} size="sm" className="shadow-none" /> <span className="truncate">{SAVE_NAME[a]}</span>
              </button>
            ))}
          </div>
        )}
        {t.loadError && app !== 'notion' && <p className="text-sm text-destructive">{t.loadError}</p>}
        <TaskTargetFields app={app} t={t} />
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="save-title">
          Title
        </label>
        <input
          id="save-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          className="h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm"
        />
        <label className="block text-xs font-medium text-muted-foreground" htmlFor="save-content">
          {app === 'notion' ? 'Content' : 'Description'}
        </label>
        <textarea
          id="save-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={10}
          className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2 font-mono text-xs leading-relaxed outline-none focus-visible:border-ink/40"
        />
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" /> DocuMind writes to {SAVE_NAME[app]} only from your click, on this preview.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => onOpenChange(false)} disabled={busy} className={btn.secondary}>
            Cancel
          </button>
          <button onClick={approve} disabled={busy || !content.trim() || (app !== 'notion' && !t.ready)} className={cn(btn.accent)}>
            {busy ? <Loader2 className="animate-spin" /> : <ArrowUpRight />} {app === 'notion' ? 'Create page' : app === 'atlassian' ? 'Create task' : 'Create issue'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
