'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  Check,
  CircleSlash,
  Clock3,
  Download,
  Eye,
  FileText,
  Loader2,
  Lock,
  MessageSquareText,
  PenLine,
  Plug,
  Search,
  ShieldCheck,
  Unplug,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { timeAgo } from '@/lib/format'
import {
  disconnectConnector,
  getConnectorActivity,
  getConnectorTools,
  getDocuments,
  getNotionPages,
  importNotionPage,
  searchNotion,
  setConnectorRule,
  startConnect,
  type ConnectorActivity,
  type ConnectorInfo,
  type ConnectorTool,
  type ConnectorToolState,
  type NotionHit,
} from '@/lib/api'
import { useWorkspace } from '@/lib/workspace'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useConfirm } from '@/components/shared/confirm'
import { btn } from '@/components/shared/brand'
import { ConnectAssistant } from '@/components/settings/connect-assistant'
import { ExtensionPairing } from '@/components/settings/extension-pairing'
import { TelegramLink, useTelegram } from '@/components/settings/telegram-link'
import { AppIcon } from './app-icon'

/** Telegram connects with its own one-time link (the same card as in Settings). */
function TelegramConnect({ onChanged }: { onChanged: () => void }) {
  const { status, refresh } = useTelegram()
  const linked = status?.linked
  const was = useRef(linked)
  useEffect(() => {
    if (was.current !== undefined && linked !== was.current) onChanged()
    was.current = linked
  }, [linked, onChanged])
  return status?.enabled ? <TelegramLink status={status} refresh={refresh} /> : null
}

/** What already does the job, for an app that's planned: nobody leaves with nothing. */
const TODAY: Record<string, { text: string; do: string; href: string }> = {
  claude: { text: 'Signing in from inside Claude is being set up. Claude Code and Claude Desktop can use your library today, with a key.', do: 'Use it with a key', href: '/connectors?connector=assistants' },
  chatgpt: { text: 'Signing in from inside ChatGPT is being set up. Claude, Cursor and VS Code can use your library today, with a key.', do: 'See those', href: '/connectors?connector=assistants' },
  slack: { text: 'Posting to a channel is on the way. Today, every conversation has a link you can paste into one.', do: 'Ask something', href: '/chat?new' },
}

export const KIND_LABEL: Record<ConnectorTool['kind'], string> = { read: 'Read', import: 'Import', act: 'Acts' }
const MODE_LABEL = { on: 'Allowed', ask: 'Ask first', off: 'Off' } as const

export function StatusPill({ c }: { c: ConnectorInfo }) {
  const [label, tone] = c.connected
    ? ['Connected', 'bg-success/12 text-success']
    : c.expired
      ? ['Reconnect', 'bg-warning/15 text-warning']
      : c.status === 'connect'
        ? ['Ready to connect', 'bg-brand/10 text-brand']
        : c.status === 'builtin'
          ? ['In DocuMind', 'bg-surface text-muted-foreground border border-border']
          : ['Planned', 'bg-transparent text-muted-foreground border border-dashed border-border']
  return <span className={cn('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-medium', tone)}>
    {c.connected && <span className="size-1.5 rounded-full bg-success" />}
    {label}
  </span>
}

function Section({ title, icon: Icon, children, aside }: { title: string; icon: typeof Plug; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-t border-border px-6 py-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-muted-foreground" /> {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** One tool's rule: a segmented control with only the modes its kind allows. */
function RuleRow({ tool, mode, onChange, busy }: { tool: ConnectorTool; mode: string; onChange: (m: string) => void; busy: boolean }) {
  return (
    <li className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-medium">
          {tool.label}
          <span className={cn('rounded-md px-1.5 py-px text-[11px] font-medium', tool.kind === 'act' ? 'bg-brand/10 text-brand' : 'bg-surface text-muted-foreground')}>
            {KIND_LABEL[tool.kind]}
          </span>
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground" title={tool.detail}>{tool.detail}</p>
      </div>
      <div role="radiogroup" aria-label={`Rule for ${tool.label}`} className="inline-flex shrink-0 rounded-lg border border-border bg-surface p-0.5">
        {tool.modes.map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={mode === m}
            disabled={busy}
            onClick={() => mode !== m && onChange(m)}
            className={cn(
              'h-8 rounded-md px-3 text-xs font-medium transition-[background-color,color,box-shadow] duration-150',
              mode === m
                ? m === 'ask'
                  ? 'bg-brand text-brand-foreground shadow-soft'
                  : m === 'off'
                    ? 'bg-card text-foreground shadow-soft'
                    : 'bg-ink text-ink-foreground shadow-soft'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {MODE_LABEL[m]}
          </button>
        ))}
      </div>
    </li>
  )
}

function ActivityList({ items }: { items: ConnectorActivity[] | null }) {
  if (items === null) return <p className="text-xs text-muted-foreground">Loading…</p>
  if (!items.length) return <p className="text-xs text-muted-foreground">Nothing yet. Searches, imports and pages DocuMind creates appear here.</p>
  return (
    <ol className="relative space-y-3 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-border">
      {items.map((a, i) => (
        <li key={i} className="relative flex gap-3">
          <span
            className={cn(
              'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border bg-card',
              a.status === 'failed' ? 'border-destructive/40 text-destructive' : a.actor === 'assistant' ? 'border-brand/40 text-brand' : 'border-border text-muted-foreground',
            )}
            title={a.actor === 'assistant' ? 'DocuMind did this while answering' : 'You did this'}
          >
            {a.status === 'failed' ? <AlertTriangle className="size-3" /> : a.actor === 'assistant' ? <Bot className="size-3" /> : <User className="size-3" />}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="text-sm leading-snug">{a.summary}</p>
            <p className="text-[11px] text-muted-foreground">
              {a.actor === 'assistant' ? 'DocuMind, while answering' : 'You'} · {timeAgo(new Date(a.at))}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}

const untitled = (t: string) => (!t || t === 'Untitled' ? 'Untitled page' : t)

/** Wait until an imported page is indexed, so "Ask" opens a chat that can answer right away. */
async function whenIndexed(id: string, timeoutMs = 90_000): Promise<boolean> {
  const until = Date.now() + timeoutMs
  while (Date.now() < until) {
    const doc = (await getDocuments().catch(() => [])).find((d) => d.id === id)
    if (doc?.status === 'indexed') return true
    if (doc && (doc.status === 'failed' || doc.status === 'error')) return false
    await new Promise((r) => setTimeout(r, 1500))
  }
  return false
}

/**
 * The person's Notion, listed: every page DocuMind can see, newest first, with a search that narrows it.
 * Ask imports the page and opens a chat on it; Import only adds it to the library.
 */
function NotionPages({ canImport, canSearch }: { canImport: boolean; canSearch: boolean }) {
  const router = useRouter()
  const { refresh } = useWorkspace()
  const [all, setAll] = useState<NotionHit[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<NotionHit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<Record<string, 'importing' | 'preparing' | 'done' | string>>({})

  useEffect(() => {
    if (!canSearch) return
    getNotionPages()
      .then((r) => setAll(r.pages))
      .catch((err) => setError(err instanceof Error ? err.message : 'Couldn’t list your pages'))
  }, [canSearch])

  const run = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return setFound(null)
    setBusy(true)
    try {
      setFound((await searchNotion(q.trim())).results)
    } catch (err) {
      toast.error('Notion search didn’t work', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  const bring = async (h: NotionHit, ask: boolean) => {
    setState((s) => ({ ...s, [h.id]: ask ? 'preparing' : 'importing' }))
    try {
      const doc = await importNotionPage(h.id)
      refresh()
      if (!ask) {
        setState((s) => ({ ...s, [h.id]: 'done' }))
        toast.success(`${untitled(doc.filename.replace(/\.txt$/, ''))} is being added to your library`)
        return
      }
      if (await whenIndexed(doc.id)) {
        await refresh()          // the chat page opens the document from the library list: make sure it's there
        router.push(`/chat?docId=${doc.id}`)
      }
      else setState((s) => ({ ...s, [h.id]: 'That page couldn’t be prepared for questions.' }))
    } catch (err) {
      setState((s) => ({ ...s, [h.id]: err instanceof Error ? err.message : 'Import failed' }))
    }
  }

  if (!canSearch) return <p className="text-sm text-muted-foreground">Listing and searching pages is switched off in the rules below.</p>
  const list = found ?? all
  return (
    <div>
      <form onSubmit={run} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            if (!e.target.value) setFound(null)
          }}
          placeholder="Search your Notion"
          aria-label="Search your Notion"
          className="h-11 w-full rounded-xl border border-input bg-card pl-9 pr-24 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ink/40 sm:text-sm"
        />
        <button type="submit" disabled={busy || !q.trim()} className={cn(btn.primary, 'absolute right-1.5 top-1/2 h-8 -translate-y-1/2 px-3')}>
          {busy ? <Loader2 className="animate-spin" /> : 'Search'}
        </button>
      </form>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span>{found ? `${found.length} found for “${q.trim()}”` : all ? `${all.length} page${all.length === 1 ? '' : 's'} you can open in Notion` : ''}</span>
        {found && (
          <button onClick={() => { setFound(null); setQ('') }} className="font-medium hover:text-foreground">Show all pages</button>
        )}
      </div>
      {error ? (
        <p className="mt-2 text-sm text-destructive">{error}</p>
      ) : !list ? (
        <div className="mt-2 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-surface" />)}</div>
      ) : (
        <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {list.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">{found ? 'No page matches. Try another word from its title or text.' : 'No pages yet.'}</li>}
          {list.map((h) => {
            const st = state[h.id]
            const failed = st && !['importing', 'preparing', 'done'].includes(st)
            return (
              <li key={h.id} className="group flex items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-surface/60">
                <AppIcon id="notion" size="sm" className="shadow-none" />
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-sm font-medium', untitled(h.title) === 'Untitled page' && 'text-muted-foreground')}>{untitled(h.title)}</p>
                  {failed ? (
                    <p className="truncate text-xs text-destructive">{st}</p>
                  ) : st === 'preparing' ? (
                    <p className="text-xs text-muted-foreground">Reading the page… the chat opens when it’s ready</p>
                  ) : h.edited ? (
                    <p className="text-xs text-muted-foreground">Edited {timeAgo(new Date(h.edited))}</p>
                  ) : null}
                </div>
                {h.url && (
                  <a href={h.url} target="_blank" rel="noopener noreferrer" className={btn.iconSm} aria-label={`Open ${untitled(h.title)} in Notion`} title="Open in Notion">
                    <ArrowUpRight />
                  </a>
                )}
                {canImport &&
                  (st === 'done' ? (
                    <Link href="/documents" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-success hover:bg-success/10">
                      <Check className="size-3.5" /> In library
                    </Link>
                  ) : (
                    <>
                      <button onClick={() => bring(h, false)} disabled={!!st && !failed} className={cn(btn.ghost, 'h-8 px-2 text-xs')} title="Add to your library">
                        {st === 'importing' ? <Loader2 className="animate-spin" /> : <Download />}
                        <span className="hidden sm:inline">Import</span>
                      </button>
                      <button onClick={() => bring(h, true)} disabled={!!st && !failed} className={cn(btn.primary, 'h-8 px-2.5 text-xs')} title="Open a chat about this page">
                        {st === 'preparing' ? <Loader2 className="animate-spin" /> : <MessageSquareText />} Ask
                      </button>
                    </>
                  ))}
              </li>
            )
          })}
        </ul>
      )}
      {!canImport && <p className="mt-2 text-xs text-muted-foreground">Importing is switched off in the rules below, so pages can be opened but not added.</p>}
    </div>
  )
}

export function ConnectorSheet({
  connector: c,
  open,
  onOpenChange,
  onChanged,
}: {
  connector: ConnectorInfo | null
  open: boolean
  onOpenChange: (o: boolean) => void
  onChanged: () => void
}) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState<string | null>(null)
  const [rules, setRules] = useState<Record<string, string>>({})
  const [activity, setActivity] = useState<ConnectorActivity[] | null>(null)
  const [found, setFound] = useState<ConnectorToolState[] | null>(null)
  const [toolsError, setToolsError] = useState<string | null>(null)
  const id = c?.id

  // Apps whose tools come from the app itself: list them once connected.
  useEffect(() => {
    setFound(null)
    setToolsError(null)
    if (!open || !c?.discover || !c.connected) return
    getConnectorTools(c.id)
      .then((r) => {
        setFound(r.tools)
        setRules(Object.fromEntries(r.tools.map((t) => [t.id, t.mode])))
      })
      .catch((err) => setToolsError(err instanceof Error ? err.message : 'Couldn’t list the tools'))
  }, [open, c?.id, c?.discover, c?.connected])

  useEffect(() => setRules(c?.rules ?? {}), [c])

  const loadActivity = useCallback(() => {
    if (!id || c?.status !== 'connect') return
    getConnectorActivity(id)
      .then((r) => setActivity(r.activity))
      .catch(() => setActivity([]))
  }, [id, c?.status])

  const prevOpen = useRef(false)
  useEffect(() => {
    if (open && !prevOpen.current) {
      setActivity(null)
      loadActivity()
    }
    prevOpen.current = open
  }, [open, loadActivity])

  if (!c) return null

  const connect = async () => {
    setBusy('connect')
    try {
      window.location.href = (await startConnect(c.id)).url
    } catch (err) {
      setBusy(null)
      toast.error(`Couldn’t start connecting ${c.name}`, { description: err instanceof Error ? err.message : undefined })
    }
  }

  const disconnect = async () => {
    const ok = await confirm({
      title: `Disconnect ${c.name}?`,
      description: `DocuMind deletes its ${c.name} sign-in and stops using it in answers. Pages you imported stay in your library.`,
      confirmLabel: 'Disconnect',
      destructive: true,
    })
    if (!ok) return
    setBusy('disconnect')
    try {
      await disconnectConnector(c.id)
      toast.success(`${c.name} disconnected`)
      onChanged()
      loadActivity()
    } catch (err) {
      toast.error('Couldn’t disconnect', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  const changeRule = async (tool: string, mode: string) => {
    const before = rules
    setRules((r) => ({ ...r, [tool]: mode }))
    setBusy(`rule-${tool}`)
    try {
      setRules((await setConnectorRule(c.id, tool, mode)).rules)
      onChanged()
    } catch (err) {
      setRules(before)
      toast.error('Couldn’t change that rule', { description: err instanceof Error ? err.message : undefined })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="overflow-y-auto sm:max-w-xl">
        <div className="relative px-6 pb-5 pt-6">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-28 opacity-80"
            style={{ background: 'radial-gradient(80% 100% at 15% 0%, color-mix(in oklab, var(--brand) 9%, transparent), transparent 70%)' }}
          />
          <div className="relative flex items-start gap-4 pr-8">
            <AppIcon id={c.id} size="lg" />
            <div className="min-w-0 flex-1">
              <SheetTitle className="font-display text-[1.7rem]">{c.name}</SheetTitle>
              <div className="mt-1.5">
                <StatusPill c={c} />
              </div>
            </div>
          </div>
          <SheetDescription className="relative mt-4 leading-relaxed">{c.summary}</SheetDescription>
        </div>

        {c.status === 'connect' && (
          <>
            <Section title="Connection" icon={Plug}>
              {c.connected ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success/12 text-success">
                    <Check className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.label || `${c.name} workspace`}</p>
                    <p className="text-xs text-muted-foreground">
                      Connected {c.connected_at ? timeAgo(new Date(c.connected_at)) : ''}
                      {c.last_used_at ? ` · last used ${timeAgo(new Date(c.last_used_at))}` : ''}
                    </p>
                  </div>
                  <button onClick={disconnect} disabled={busy !== null} className={cn(btn.secondary, 'h-8 text-xs')}>
                    {busy === 'disconnect' ? <Loader2 className="animate-spin" /> : <Unplug />} Disconnect
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-card p-4">
                  {c.expired && (
                    <p className="mb-3 flex items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
                      <AlertTriangle className="size-3.5" /> The connection expired. Connect again to keep using it.
                    </p>
                  )}
                  <ul className="space-y-2.5 text-sm">
                    <li className="flex gap-2.5"><Eye className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {c.sees}. Nothing changes in {c.name} without you.</li>
                    <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> Creating anything in {c.name} always waits for your approval.</li>
                    <li className="flex gap-2.5"><Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> The sign-in stays encrypted on DocuMind’s server; disconnecting deletes it.</li>
                  </ul>
                  <button onClick={connect} disabled={busy !== null} className={cn(btn.accent, 'mt-4 h-10 w-full text-sm')}>
                    {busy === 'connect' ? <Loader2 className="animate-spin" /> : <Plug />} {c.expired ? 'Reconnect' : 'Connect'} {c.name}
                  </button>
                  <p className="mt-2.5 text-center text-[11px] text-muted-foreground">{c.how}</p>
                </div>
              )}
            </Section>

            {c.connected && c.id === 'notion' && (
              <Section title="Your pages" icon={FileText} aside={<span className="text-[11px] text-muted-foreground">Ask opens a chat on the page</span>}>
                <NotionPages canImport={rules.import !== 'off'} canSearch={rules.search !== 'off'} />
              </Section>
            )}

            {c.connected && c.id === 'notion' && (
              <Section title="Inside Notion" icon={MessageSquareText}>
                <div className="flex gap-3 rounded-xl border border-border bg-card p-4">
                  <span className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-ink-foreground shadow-raised">
                    <MessageSquareText className="size-4" />
                    <span className="absolute -inset-1 animate-ping rounded-full border border-brand/40 motion-reduce:hidden" />
                  </span>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Want DocuMind right on your Notion pages? With the <Link href="/extension" className="font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-brand">DocuMind browser extension</Link>, open its
                    Settings and switch on <b className="text-foreground">Notion</b> under “On the sites you use”. A small tile appears on your
                    Notion pages; press it to ask about the one you’re on.
                  </p>
                </div>
              </Section>
            )}

            <Section title="Tools and your rules" icon={ShieldCheck} aside={<span className="text-[11px] text-muted-foreground">Saved for you</span>}>
              {c.discover && !c.connected ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm leading-relaxed text-muted-foreground">
                  After you connect, DocuMind lists the tools {c.name} offers. Tools that only read start as <b className="text-foreground">Allowed</b>;
                  anything that changes {c.name} starts as <b className="text-foreground">Ask first</b>, and can never be fully automatic.
                </p>
              ) : c.discover && toolsError ? (
                <p className="text-sm text-destructive">{toolsError}</p>
              ) : c.discover && !found ? (
                <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-surface" />)}</div>
              ) : (
                <>
                  {c.discover && found && (
                    <p className="mb-1 text-xs text-muted-foreground">
                      {found.filter((t) => t.kind === 'read').length} that read · {found.filter((t) => t.kind === 'act').length} that change {c.name}, as {c.name} labels them
                    </p>
                  )}
                  <ul className="divide-y divide-border">
                    {(c.discover ? found ?? [] : c.tools).map((t) => (
                      <RuleRow key={t.id} tool={t} mode={rules[t.id] ?? t.default} busy={busy === `rule-${t.id}`} onChange={(m) => changeRule(t.id, m)} />
                    ))}
                  </ul>
                </>
              )}
              <p className="mt-2 flex gap-2 rounded-lg bg-surface px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <CircleSlash className="mt-0.5 size-3.5 shrink-0" />
                Text from {c.name} is treated like an upload: checked for hidden instructions, and it can never make DocuMind act on its own.
              </p>
            </Section>


            <Section title="Activity" icon={Clock3} aside={activity && activity.length > 0 ? <button onClick={loadActivity} className="text-[11px] text-muted-foreground hover:text-foreground">Refresh</button> : undefined}>
              <ActivityList items={activity} />
            </Section>
          </>
        )}

        {c.status === 'builtin' && (
          <Section title="How it works" icon={Plug}>
            <dl className="mb-4 grid gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">How it connects</dt><dd>{c.how}</dd></div>
              <div><dt className="text-xs text-muted-foreground">What DocuMind can see</dt><dd>{c.sees}</dd></div>
            </dl>
            {(c.id === 'gmail' || c.id === 'docs') && (
              <ol className="mb-4 list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
                <li><Link href="/extension#get" className="font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-brand">Get the DocuMind extension</Link> and link it to this library (below).</li>
                <li>In the extension’s settings, switch the tile on for <b className="text-foreground">{c.id === 'gmail' ? 'Gmail' : 'Google Docs'}</b>.</li>
                <li>
                  On {c.id === 'gmail' ? 'an email' : 'a document'}, press the tile, then <b className="text-foreground">Fact-check</b>
                  {c.id === 'gmail' ? ' or Add this page.' : '. Select a passage first to check just that part.'}
                </li>
              </ol>
            )}
            {c.id === 'extension' && (
              <Link href="/extension" className={cn(btn.accent, 'mb-4 h-10 w-full')}>
                Get the extension, or try it first <ArrowUpRight />
              </Link>
            )}
            {(c.id === 'extension' || c.id === 'gmail' || c.id === 'docs') && <ExtensionPairing />}
            {c.id === 'assistants' && <ConnectAssistant />}
            {c.id === 'telegram' && <TelegramConnect onChanged={onChanged} />}
            {c.open_in && (
              <Link href={c.open_in} className={cn(btn.primary, 'h-10 w-full')}>
                Open the library <ArrowUpRight />
              </Link>
            )}
          </Section>
        )}

        {c.status === 'planned' && (
          <Section title={c.phase === 'Next' ? 'Almost here' : 'On our list'} icon={PenLine}>
            {TODAY[c.id] && (
              <div className="mb-5 rounded-xl border border-border bg-card p-4">
                <p className="text-sm leading-relaxed">{TODAY[c.id].text}</p>
                <a href={TODAY[c.id].href} className={cn(btn.accent, 'mt-3.5')}>
                  {TODAY[c.id].do}
                </a>
              </div>
            )}
            <dl className="grid gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">How it will connect</dt><dd>{c.how}</dd></div>
              <div><dt className="text-xs text-muted-foreground">What DocuMind will see</dt><dd>{c.sees}</dd></div>
            </dl>
          </Section>
        )}
      </SheetContent>
    </Sheet>
  )
}
