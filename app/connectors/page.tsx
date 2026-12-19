'use client'

import '@/components/connectors/patch-board.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { getConnectorActivity, getConnectors, type ConnectorActivity, type ConnectorInfo } from '@/lib/api'
import { timeAgo } from '@/lib/format'
import { MarkerRow } from '@/components/shared/marker'
import { Blank, Page, PageTitle } from '@/components/shared/page'
import { AppIcon } from '@/components/connectors/app-icon'
import { PatchBoard } from '@/components/connectors/patch-board'
import { ConnectorSheet } from '@/components/connectors/connector-sheet'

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
  const matches = new Set(shown.map((c) => c.id))

  return (
    <Page>
      <PageTitle title={'Plug in your *apps*'}>
        Connect one and DocuMind can search it, cite it and bring things in from it. Anything that would change the app waits for your yes.
      </PageTitle>

      {data === undefined ? (
        <div className="mt-14 grid gap-x-40 lg:grid-cols-2" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="my-2 h-14 animate-pulse rounded-xl border-[1.5px] border-dashed border-border" style={{ animationDelay: `${i * 80}ms` }} />
          ))}
        </div>
      ) : data === null ? (
        <Blank className="mt-14 text-[15px] text-muted-foreground">This server doesn’t offer connectors yet. Everything else in DocuMind works as usual.</Blank>
      ) : (
        <>
          <div className="mb-10 mt-9 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <MarkerRow className="-mx-3 flex flex-wrap" role="group" aria-label="Filter by kind">
              {CATEGORIES.filter(([k]) => k === 'all' || all.some((c) => c.category === k)).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => setCat(k)}
                  aria-pressed={cat === k}
                  data-marked={cat === k ? 'true' : undefined}
                  className={cn('rounded-md px-3 py-1 text-[15px] transition-colors', cat === k ? 'font-medium text-foreground' : 'text-muted-foreground hover:text-foreground')}
                >
                  {l}
                </button>
              ))}
            </MarkerRow>
            <label className="flex h-10 w-full items-center gap-2 rounded-full border border-border bg-card px-4 focus-within:border-foreground/30 sm:w-56">
              <Search className="size-4 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an app" aria-label="Find an app" className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm" />
            </label>
          </div>

          {!data.available && (
            <p className="mb-8 rounded-2xl border border-warning/30 bg-warning/8 px-5 py-4 text-[15px]">Connecting apps isn’t switched on for this server yet. The sources already in DocuMind still work.</p>
          )}

          <PatchBoard connectors={all} lit={(c) => matches.has(c.id)} onSelect={setOpenId} />
          {shown.length === 0 && <p className="mt-6 text-center text-[15px] text-muted-foreground">No app is called that.</p>}
          <Lately apps={all.filter((c) => c.connected)} />
        </>
      )}

      <ConnectorSheet connector={open} open={!!open} onOpenChange={(o) => !o && setOpenId(null)} onChanged={load} />
    </Page>
  )
}

type Done = ConnectorActivity & { app: ConnectorInfo }

/** What was read, brought in or sent, across every connected app. */
function Lately({ apps }: { apps: ConnectorInfo[] }) {
  const [done, setDone] = useState<Done[] | null>(null)
  const ids = apps.map((a) => a.id).join()
  useEffect(() => {
    if (!ids) return setDone(null)
    let live = true
    Promise.all(apps.map((app) => getConnectorActivity(app.id).then((r) => r.activity.map((a) => ({ ...a, app }))).catch(() => [] as Done[]))).then(
      (all) => live && setDone(all.flat().sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 8)),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])
  if (!done?.length) return null
  return (
    <section className="mt-24">
      <h2 className="font-display text-[clamp(1.5rem,1.1rem+1.2vw,2.1rem)]">What it did lately</h2>
      <ol className="mt-4 max-w-4xl">
        {done.map((d, i) => (
          <li key={i} className="stagger-in flex items-center gap-4 border-t border-border py-3.5 first:border-t-0" style={{ ['--i' as string]: i }}>
            <AppIcon id={d.app.id} size="sm" />
            <span className={cn('min-w-0 flex-1 text-[15px]', d.status === 'failed' && 'text-destructive')}>{d.summary}</span>
            <span className="hidden shrink-0 text-[13px] text-muted-foreground sm:inline">{d.actor === 'assistant' ? 'DocuMind, while answering' : 'You'}</span>
            <span className="w-20 shrink-0 text-right text-[13px] text-muted-foreground">{timeAgo(new Date(d.at))}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
