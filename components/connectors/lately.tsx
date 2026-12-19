'use client'

import { useEffect, useMemo, useState } from 'react'
import { getConnectorActivity, type ConnectorActivity, type ConnectorInfo } from '@/lib/api'
import { plural, timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AppIcon } from './app-icon'

type Done = ConnectorActivity & { app: ConnectorInfo }
type Moment =
  | { kind: 'look'; at: string; words: string; apps: { app: ConnectorInfo; found: number }[] }
  | { kind: 'one'; at: string; done: Done }

const LOOKED = /^Looked for “(.+)” while answering: (\d+) found$/
const TOGETHER = 3 * 60_000
const SHOWN = 6

/** One question looks in several apps at once: that's one thing that happened, not five. */
export function moments(list: Done[]): Moment[] {
  const out: Moment[] = []
  for (const d of list) {
    const m = LOOKED.exec(d.summary)
    if (!m) {
      out.push({ kind: 'one', at: d.at, done: d })
      continue
    }
    const entry = { app: d.app, found: Number(m[2]) }
    const same = out.find(
      (x): x is Extract<Moment, { kind: 'look' }> =>
        x.kind === 'look' && x.words === m[1] && Math.abs(+new Date(x.at) - +new Date(d.at)) < TOGETHER && !x.apps.some((a) => a.app.id === d.app.id),
    )
    if (same) same.apps.push(entry)
    else out.push({ kind: 'look', at: d.at, words: m[1], apps: [entry] })
  }
  for (const x of out) if (x.kind === 'look') x.apps.sort((a, b) => b.found - a.found)
  return out
}

/** What DocuMind read, brought in or added, across every app. */
export function Lately({ apps }: { apps: ConnectorInfo[] }) {
  const [done, setDone] = useState<Done[] | null>(null)
  const ids = apps.map((a) => a.id).join()
  useEffect(() => {
    if (!ids) return setDone(null)
    let live = true
    Promise.all(apps.map((app) => getConnectorActivity(app.id).then((r) => r.activity.map((a) => ({ ...a, app }))).catch(() => [] as Done[]))).then(
      (all) => live && setDone(all.flat().sort((a, b) => +new Date(b.at) - +new Date(a.at))),
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])
  const list = useMemo(() => moments(done ?? []).slice(0, SHOWN), [done])
  if (!list.length) return null
  return (
    <section className="mt-28 grid gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-10 lg:self-start">
        <h2 className="font-display text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)]">What it did lately</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Each time DocuMind looks inside one of your apps, or adds something to it, it writes it down here.</p>
      </div>
      <ol>
        {list.map((m, i) => (
          <li key={i} className="stagger-in border-t border-border py-6 first:border-t-0 lg:first:pt-1" style={{ ['--i' as string]: i }}>
            {m.kind === 'look' ? <Look m={m} /> : <One d={m.done} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Look({ m }: { m: Extract<Moment, { kind: 'look' }> }) {
  const total = m.apps.reduce((n, a) => n + a.found, 0)
  return (
    <>
      <div className="flex items-baseline justify-between gap-6">
        <p className="min-w-0 text-[15px] text-muted-foreground">
          To answer you, it looked in {m.apps.length === 1 ? m.apps[0].app.name : plural(m.apps.length, 'app')} for{' '}
          <span className="font-[family-name:var(--font-newsreader)] text-[1.3em] italic text-foreground">“{m.words}”</span>
        </p>
        <span className="shrink-0 text-[13px] text-muted-foreground">{timeAgo(new Date(m.at))}</span>
      </div>
      <ul className="mt-3.5 flex flex-wrap gap-2.5">
        {m.apps.map(({ app, found }) => (
          <li key={app.id} className={cn('flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-3.5 text-[14px]', found ? 'border border-border bg-card' : 'text-muted-foreground')}>
            <AppIcon id={app.id} size="sm" className={cn('shadow-none', !found && 'opacity-50 grayscale')} />
            <span>
              {app.name} {found ? <b className="ml-0.5 rounded-[3px] bg-highlight px-1.5 font-semibold tabular-nums">{found} found</b> : <span className="opacity-75">nothing</span>}
            </span>
          </li>
        ))}
      </ul>
      {total === 0 && <p className="sr-only">Nothing was found.</p>}
    </>
  )
}

function One({ d }: { d: Done }) {
  return (
    <div className="flex items-center gap-4">
      <AppIcon id={d.app.id} size="sm" />
      <p className="min-w-0 flex-1">
        <span className={cn('text-[15px]', d.status === 'failed' && 'text-destructive')}>{d.summary}</span>
        <span className="block text-[13px] text-muted-foreground">{d.actor === 'assistant' ? 'DocuMind, while answering' : 'You'}</span>
      </p>
      <span className="shrink-0 text-[13px] text-muted-foreground">{timeAgo(new Date(d.at))}</span>
    </div>
  )
}
