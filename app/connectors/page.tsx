'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Loader2, MessageSquareQuote, MousePointerClick, Plug, Search, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { getConnectors, startConnect, type ConnectorInfo } from '@/lib/api'
import { PageHeader, btn } from '@/components/shared/brand'
import { AppIcon } from '@/components/connectors/app-icon'
import { Orbit } from '@/components/connectors/orbit'
import { ConnectorSheet, KIND_LABEL, StatusPill } from '@/components/connectors/connector-sheet'

const CATEGORIES = [
  ['all', 'All'],
  ['notes', 'Notes and docs'],
  ['files', 'Files'],
  ['chat', 'Messaging'],
  ['work', 'Work'],
  ['code', 'Code'],
  ['web', 'Web'],
  ['ai', 'AI assistants'],
] as const

/** What each app does with DocuMind, for apps without tools of their own yet. */
const CAPS: Record<string, string[]> = {
  drive: ['Import'], dropbox: ['Import'], web: ['Import'], extension: ['Import', 'Read'], assistants: ['Read'],
  calendar: ['Read', 'Acts'], linear: ['Read', 'Acts'], atlassian: ['Read', 'Acts'], github: ['Read', 'Acts'],
  telegram: ['Read', 'Import'],
  slack: ['Acts'], gmail: ['Read', 'Import'], docs: ['Read', 'Import'],
}

function caps(c: ConnectorInfo) {
  return c.tools.length ? [...new Set(c.tools.map((t) => KIND_LABEL[t.kind]))] : CAPS[c.id] ?? []
}

function Card({ c, onOpen }: { c: ConnectorInfo; onOpen: () => void }) {
  const planned = c.status === 'planned'
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group relative flex h-full flex-col rounded-2xl border bg-card p-4 text-left shadow-soft transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
        c.connected ? 'border-success/35' : c.status === 'connect' ? 'border-brand/30' : 'border-border',
        planned && 'bg-card/60',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <AppIcon id={c.id} className={cn(planned && 'opacity-80')} />
        <StatusPill c={c} />
      </div>
      <p className="mt-3.5 text-[15px] font-semibold leading-tight">{c.name}</p>
      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{c.summary}</p>
      <div className="mt-auto flex items-center justify-between gap-2 pt-4">
        <span className="flex flex-wrap gap-1">
          {caps(c).map((k) => (
            <span key={k} className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium', k === 'Acts' ? 'bg-brand/10 text-brand' : 'bg-surface text-muted-foreground')}>
              {k}
            </span>
          ))}
        </span>
        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
          {c.connected ? 'Manage' : c.status === 'connect' ? 'Connect' : c.status === 'builtin' ? 'Open' : 'Details'}
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </button>
  )
}

/** The one app ready to connect, given the room it deserves: what happens in three steps, and Connect right here. */
function Featured({ c, onOpen }: { c: ConnectorInfo; onOpen: () => void }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try {
      window.location.href = (await startConnect(c.id)).url
    } catch (err) {
      setBusy(false)
      toast.error(`Couldn’t start connecting ${c.name}`, { description: err instanceof Error ? err.message : undefined })
    }
  }
  const steps = [
    { icon: Plug, title: `Sign in to ${c.name}`, text: 'In its own window. DocuMind registers itself, nothing to set up.' },
    { icon: MousePointerClick, title: `Approve in ${c.name}`, text: 'DocuMind reads what you can open; it never changes anything without you.' },
    c.discover
      ? { icon: MessageSquareQuote, title: 'Choose what it may do', text: `Reading is allowed; anything that changes ${c.name} asks you first.` }
      : { icon: MessageSquareQuote, title: 'Ask as usual', text: 'When a document doesn’t cover it, answers cite your pages.' },
  ]
  return (
    <div className="relative overflow-hidden rounded-2xl border border-brand/30 bg-card shadow-soft">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(60% 120% at 0% 0%, color-mix(in oklab, var(--brand) 8%, transparent), transparent 60%)' }} />
      <div className="relative grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:items-center lg:p-6">
        <div className="flex items-start gap-4">
          <AppIcon id={c.id} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-lg font-semibold">{c.name}</p>
              <StatusPill c={c} />
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{c.summary}</p>
          </div>
        </div>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-xl border border-border bg-surface/60 p-3">
              <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="flex size-5 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-ink-foreground">{i + 1}</span>
                <s.icon className="size-3.5" />
              </p>
              <p className="mt-2 text-sm font-medium leading-snug">{s.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="flex flex-col gap-2 lg:w-48">
          <button onClick={go} disabled={busy} className={cn(btn.accent, 'h-auto min-h-11 w-full whitespace-normal px-3 py-2 text-center text-sm leading-snug')}>
            {busy ? <Loader2 className="animate-spin" /> : <Plug />}
            <span>Connect {c.name}</span>
          </button>
          <button onClick={onOpen} className={cn(btn.ghost, 'h-9 w-full text-xs')}>
            Rules and details
          </button>
        </div>
      </div>
    </div>
  )
}

function Group({ title, note, items, onOpen }: { title: string; note: string; items: ConnectorInfo[]; onOpen: (id: string) => void }) {
  if (!items.length) return null
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">
          {title} <span className="ml-1 text-sm font-normal tabular-nums text-muted-foreground">{items.length}</span>
        </h2>
        <p className="hidden text-xs text-muted-foreground sm:block">{note}</p>
      </div>
      {items.length === 1 && items[0].status === 'connect' && !items[0].connected ? (
        <Featured c={items[0]} onOpen={() => onOpen(items[0].id)} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((c) => (
            <Card key={c.id} c={c} onOpen={() => onOpen(c.id)} />
          ))}
        </div>
      )}
    </section>
  )
}

export default function ConnectorsPage() {
  const [data, setData] = useState<{ available: boolean; connectors: ConnectorInfo[] } | null | undefined>(undefined)
  const [cat, setCat] = useState<string>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(() => getConnectors().then(setData), [])
  useEffect(() => {
    load()
  }, [load])

  // Back from an app's sign-in: say how it went and show that app.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const id = p.get('connector')
    if (!id) return
    if (p.get('connected')) toast.success('Connected', { description: 'DocuMind can now use it under the rules you set.' })
    else if (p.get('error') === 'cancelled') toast.message('Connecting was cancelled')
    else if (p.get('error')) toast.error('Connecting didn’t finish', { description: 'Try again in a minute.' })
    setOpenId(id)
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const all = useMemo(() => data?.connectors ?? [], [data])
  const shown = all.filter(
    (c) => (cat === 'all' || c.category === cat) && `${c.name} ${c.summary}`.toLowerCase().includes(q.trim().toLowerCase()),
  )
  const open = all.find((c) => c.id === openId) ?? null
  const connected = all.filter((c) => c.connected).length

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 pb-16 sm:px-6 lg:px-10">
      <PageHeader
        eyebrow="Connectors"
        title="Bring your *apps* into DocuMind"
        description="Connect an app and DocuMind’s assistant can search it, cite it in answers and import from it. Anything that changes the app waits for your approval."
        actions={
          data ? (
            <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm shadow-soft">
              <Sparkles className="size-4 text-brand" />
              <span className="tabular-nums font-medium">{connected}</span>
              <span className="text-muted-foreground">connected ·</span>
              <span className="tabular-nums font-medium">{all.filter((c) => c.status !== 'planned').length}</span>
              <span className="text-muted-foreground">available</span>
            </div>
          ) : undefined
        }
      />

      {data === undefined ? (
        <div className="h-[clamp(320px,44vw,460px)] animate-pulse rounded-3xl border border-border bg-surface" />
      ) : data === null ? (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          This server doesn’t offer connectors yet. Everything else in DocuMind works as usual.
        </div>
      ) : (
        <>
          <Orbit connectors={all} onSelect={setOpenId} />

          {!data.available && (
            <p className="rounded-xl border border-warning/30 bg-warning/8 px-4 py-3 text-sm text-foreground">
              Connecting apps isn’t switched on for this server yet. The sources already in DocuMind still work.
            </p>
          )}

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by kind">
              {CATEGORIES.filter(([k]) => k === 'all' || all.some((c) => c.category === k)).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setCat(k)}
                  aria-pressed={cat === k}
                  className={cn(
                    'h-9 rounded-full border px-3.5 text-sm transition-colors',
                    cat === k ? 'border-ink bg-ink text-ink-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="relative md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search apps"
                aria-label="Search apps"
                className="h-10 w-full rounded-xl border border-input bg-card pl-9 pr-3 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ink/40 sm:text-sm"
              />
            </div>
          </div>

          {shown.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">No app matches that search.</p>
          ) : (
            <div className="space-y-10">
              <Group title="Connected" note="Working for you now" items={shown.filter((c) => c.connected)} onOpen={setOpenId} />
              <Group title="Ready to connect" note="One sign-in, nothing to set up" items={shown.filter((c) => c.status === 'connect' && !c.connected)} onOpen={setOpenId} />
              <Group title="Already in DocuMind" note="Use them from the library, the extension or Settings" items={shown.filter((c) => c.status === 'builtin' && !c.connected)} onOpen={setOpenId} />
              <Group title="Coming next" note="Planned, in this order" items={shown.filter((c) => c.status === 'planned')} onOpen={setOpenId} />
            </div>
          )}
        </>
      )}

      <ConnectorSheet connector={open} open={!!open} onOpenChange={(o) => !o && setOpenId(null)} onChanged={load} />
    </div>
  )
}
