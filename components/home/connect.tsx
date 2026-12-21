'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getConnectors, type ConnectorInfo } from '@/lib/api'
import { useReveal } from '@/lib/motion'
import { LogoMark } from '@/components/shared/brand'
import { AppIcon } from '@/components/connectors/app-icon'
import { Rise } from '@/components/shared/rise'

type Spot = { id: string; name: string; does: string; href?: string }

const IN: Spot[] = [
  { id: 'upload', name: 'Your computer', does: 'Drop files in', href: '/documents?upload=1' },
  { id: 'drive', name: 'Google Drive', does: 'Pick files', href: '/documents' },
  { id: 'dropbox', name: 'Dropbox', does: 'Pick files', href: '/documents' },
  { id: 'web', name: 'A web link', does: 'Page or PDF', href: '/documents' },
  { id: 'notion', name: 'Notion', does: 'Import pages' },
]
const OUT: Spot[] = [
  { id: 'calendar', name: 'Google Calendar', does: 'Add a deadline' },
  { id: 'linear', name: 'Linear', does: 'Open an issue' },
  { id: 'atlassian', name: 'Jira and Confluence', does: 'Ticket or page' },
  { id: 'github', name: 'GitHub', does: 'Open an issue' },
  { id: 'notion', name: 'Notion', does: 'Save a page' },
]
const FROM: Spot[] = [
  { id: 'extension', name: 'Browser extension', does: 'Ask about the page you’re on', href: '/extension' },
  { id: 'telegram', name: 'Telegram', does: 'Type, speak or send a file' },
  { id: 'assistants', name: 'Claude, Cursor, VS Code', does: 'They search your library' },
]

const ROW = 88
const TOP = 44
const H = ROW * 5

function SpotCard({ s, info, side, i }: { s: Spot; info?: ConnectorInfo; side: 'in' | 'out' | 'from'; i: number }) {
  const on = info?.connected
  return (
    <Link
      href={s.href ?? '/connectors'}
      className={cn('spot group flex h-16 min-w-0 items-center gap-2.5 rounded-2xl sm:gap-3 border border-border bg-card px-3 shadow-soft transition-[border-color,transform,box-shadow] duration-300 ease-[var(--ease-out-expo)] hover:border-brand/50 hover:shadow-raised', side === 'in' && 'hover:translate-x-1', side === 'out' && 'hover:-translate-x-1', side === 'from' && 'hover:-translate-y-1')}
      style={{ transitionDelay: '0ms', animationDelay: `${i * 70}ms` }}
    >
      {s.id === 'upload' ? (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface sm:size-11 sm:rounded-xl"><Upload className="size-4 sm:size-5 text-brand" /></span>
      ) : (
        <AppIcon id={s.id} size="sm" className="sm:size-11 sm:rounded-xl transition-transform duration-300 group-hover:scale-105" />
      )}
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-[14px] font-medium">
          <span className="truncate">{s.name}</span>
          {on && <span className="size-1.5 shrink-0 rounded-full bg-success" title="Connected" />}
        </span>
        <span className="block truncate text-xs text-muted-foreground">{on ? 'Connected' : s.does}</span>
      </span>
    </Link>
  )
}

/** The curves between one side's cards and the middle. */
function Flow({ side }: { side: 'in' | 'out' }) {
  return (
    <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => {
        const y = TOP + i * ROW
        const d = side === 'in' ? `M0 ${y} C 55 ${y}, 45 ${H / 2}, 100 ${H / 2}` : `M0 ${H / 2} C 55 ${H / 2}, 45 ${y}, 100 ${y}`
        return (
          <g key={i}>
            <path d={d} fill="none" stroke="var(--border)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <path d={d} pathLength={100} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="flow-dash" style={{ animationDelay: `${i * -0.9 - (side === 'out' ? 1.4 : 0)}s` }} />
          </g>
        )
      })}
    </svg>
  )
}

export function Connect() {
  const [apps, setApps] = useState<Record<string, ConnectorInfo>>({})
  const ref = useReveal<HTMLDivElement>()
  useEffect(() => {
    getConnectors().then((d) => setApps(Object.fromEntries((d?.connectors ?? []).map((a) => [a.id, a]))))
  }, [])

  return (
    <section aria-labelledby="connect" className="connect counter relative overflow-hidden">
      <div ref={ref} className="reveal relative mx-auto w-full max-w-[86rem] px-5 py-28 sm:px-10">
        <header className="mx-auto mb-16 max-w-3xl text-center">
          <h2 id="connect" className="font-display text-[clamp(2.2rem,1.2rem+3.6vw,4.2rem)]">
            <Rise text={'In from everywhere.\nOut to where you *work*'} />
          </h2>
          <p className="mx-auto mt-5 max-w-lg text-balance text-[15px] leading-relaxed text-muted-foreground">DocuMind sits between the places you keep things and the places you get things done. Nothing is sent out until you approve it.</p>
        </header>

        <div className="grid items-stretch gap-y-10 lg:grid-cols-[15rem_1fr_11rem_1fr_15rem]">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:flex lg:flex-col lg:gap-0" role="group" aria-label="Where your files come from">
            <p className="label-mono col-span-full lg:hidden">In</p>
            {IN.map((s, i) => <div key={s.id} className="lg:flex lg:h-[88px] lg:flex-col lg:justify-center"><SpotCard s={s} info={apps[s.id]} side="in" i={i} /></div>)}
          </div>
          <div className="hidden lg:block" style={{ height: H }}><Flow side="in" /></div>
          <div className="hidden items-center justify-center lg:flex">
            <div className="hub relative flex size-44 items-center justify-center rounded-[40px] border border-border bg-card shadow-float">
              <LogoMark className="size-20" />
            </div>
          </div>
          <div className="hidden lg:block" style={{ height: H }}><Flow side="out" /></div>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:flex lg:flex-col lg:gap-0" role="group" aria-label="Where answers can go">
            <p className="label-mono col-span-full lg:hidden">Out</p>
            {OUT.map((s, i) => <div key={s.id} className="lg:flex lg:h-[88px] lg:flex-col lg:justify-center"><SpotCard s={s} info={apps[s.id]} side="out" i={i} /></div>)}
          </div>
        </div>

        <div className="mx-auto mt-14 max-w-4xl">
          <p className="mb-4 text-center text-[15px] text-muted-foreground">And ask it without opening DocuMind at all:</p>
          <div className="grid gap-3 sm:grid-cols-3">{FROM.map((s, i) => <SpotCard key={s.id} s={s} info={apps[s.id]} side="from" i={i} />)}</div>
        </div>
        <p className="mt-12 text-center">
          <Link href="/connectors" className="group inline-flex items-center gap-2 text-[15px] font-medium hover:text-brand">
            Set up your connections <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </p>
      </div>
    </section>
  )
}
