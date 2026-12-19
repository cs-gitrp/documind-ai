'use client'

import { CalendarDays, Check, Globe, LockKeyhole, Pin, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { FileBadge } from '@/components/shared/brand'
import { AppIcon } from '@/components/connectors/app-icon'
import type { ThreadItem } from './chapters'

export const Cite = ({ n }: { n: number }) => (
  <span className="mx-0.5 inline-flex size-4 -translate-y-px items-center justify-center rounded-[4px] bg-highlight align-middle font-mono text-[10px] font-semibold text-foreground">{n}</span>
)

const card = 'w-full rounded-xl border border-border bg-popover/90 p-3.5 text-[13px] leading-relaxed shadow-float backdrop-blur-md'

const FILES: [string, string, string][] = [
  ['Northwind Q3 2026 business review.txt', 'drive', '1 page'],
  ['NIST Cybersecurity Framework 2.0.pdf', 'web', '32 pages'],
  ['NIST AI Risk Management Framework.pdf', 'dropbox', '48 pages'],
]
const PASSAGES: [number, string, string, number][] = [
  [1, 'Executive summary', 'closed the third quarter of 2026 with revenue of 48.2 million dollars, up 18 percent year over year', 96],
  [2, 'Outlook', 'for Q4 2026 the company guides revenue of 51 to 53 million dollars', 61],
]
const WHERE: [string, string, string][] = [
  ['extension', 'In the side panel', 'What does this page say about renewal?'],
  ['telegram', 'In Telegram', 'A voice note: “when is it due?”'],
  ['assistants', 'In Claude', 'Search my library for the SOC 2 date'],
]
const TEAM: [string, string][] = [
  ['A', 'bg-[#d4552b]'],
  ['M', 'bg-[#257de0]'],
  ['R', 'bg-[#1f8f6f]'],
]

/** The quarter as a small diagram that draws itself. */
export function QuarterDiagram({ className }: { className?: string }) {
  const boxes: [string, string, number][] = [
    ['Revenue', '$48.2M', 52],
    ['Gross margin', '72%', 140],
    ['Customers', '3,180', 228],
  ]
  return (
    <svg viewBox="0 0 280 150" className={cn('w-full', className)} role="img" aria-label="A diagram of the quarter: revenue, gross margin and customers">
      {boxes.map(([l, , x], i) => (
        <path key={l} d={`M140 44 C 140 78, ${x} 70, ${x} 98`} pathLength={1} className="draw-line fill-none stroke-brand" strokeWidth="1.6" style={{ animationDelay: `${200 + i * 140}ms` }} />
      ))}
      <g className="pop-in">
        <rect x="84" y="12" width="112" height="32" rx="8" className="fill-ink" />
        <text x="140" y="32" textAnchor="middle" className="fill-ink-foreground text-[12px] font-medium">Q3 2026</text>
      </g>
      {boxes.map(([l, v, x], i) => (
        <g key={l} className="pop-in" style={{ animationDelay: `${500 + i * 140}ms` }}>
          <rect x={x - 42} y="98" width="84" height="42" rx="8" className="fill-card stroke-border" />
          <text x={x} y="116" textAnchor="middle" className="fill-foreground text-[13px] font-semibold">{v}</text>
          <text x={x} y="130" textAnchor="middle" className="fill-muted-foreground text-[9.5px]">{l}</text>
        </g>
      ))}
    </svg>
  )
}

/** What the person sees beside the drawing: the same conversation, as it looks in the app. */
export function ThreadCard({ item }: { item: ThreadItem }) {
  switch (item.kind) {
    case 'you':
      return <p className="ml-auto w-fit max-w-[92%] rounded-2xl rounded-br-md bg-ink px-3.5 py-2.5 text-[13.5px] leading-snug text-ink-foreground shadow-float">{item.text}</p>
    case 'checked':
      return (
        <p className="inline-flex items-center gap-1.5 rounded-full border border-success/35 bg-popover/90 px-3 py-1.5 text-xs text-success shadow-raised backdrop-blur-md">
          <ShieldCheck className="size-3.5" /> Checked against page 1
        </p>
      )
    case 'answer':
      return (
        <div className={card}>
          {item.web && (
            <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#3f6fd8] dark:text-[#8fb0ff]">
              <Globe className="size-3.5" /> From the web · not from your documents
            </p>
          )}
          {item.text}
          {item.cites?.map((n) => <Cite key={n} n={n} />)}
        </div>
      )
    case 'files':
      return (
        <ul className={cn(card, 'space-y-2.5')}>
          {FILES.map(([f, app, n], i) => (
            <li key={f} className="stagger-in flex items-center gap-2.5" style={{ animationDelay: `${i * 160}ms` }}>
              <FileBadge filename={f} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] leading-snug">{f}</span>
                <span className="block text-[11px] text-muted-foreground">{n}</span>
              </span>
              <AppIcon id={app} size="sm" className="scale-75" />
            </li>
          ))}
        </ul>
      )
    case 'passages':
      return (
        <div className="w-full space-y-2">
          {PASSAGES.map(([n, t, q, s], i) => (
            <div key={n} className={cn(card, 'stagger-in')} style={{ animationDelay: `${i * 140}ms` }}>
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Cite n={n} /> {t} · page 1
                <span className="ml-auto h-1 w-12 overflow-hidden rounded-full bg-border">
                  <span className="block h-full rounded-full bg-evidence" style={{ width: `${s}%` }} />
                </span>
              </p>
              <p className="mt-1.5">
                <span className={cn(i === 0 ? 'ink-mark' : 'text-muted-foreground')}>{q}</span>
              </p>
            </div>
          ))}
        </div>
      )
    case 'page':
      return (
        <div className={cn(card, '!p-0')}>
          <p className="flex items-center gap-2 border-b border-border px-3.5 py-2 text-xs">
            <FileBadge filename="a.txt" size="sm" className="scale-75" />
            <span className="truncate">Northwind Q3 2026 business review</span>
            <span className="ml-auto shrink-0 text-muted-foreground">page 1</span>
          </p>
          <div className="space-y-2 px-4 py-3.5 text-[12.5px] leading-[1.75]">
            <p className="font-semibold">Executive summary</p>
            <p>
              Northwind Analytics closed the third quarter of 2026 with{' '}
              <span className="ink-mark" style={{ animationDelay: '500ms' }}>revenue of 48.2 million dollars, up 18 percent year over year.</span>{' '}
              Growth was driven by the Atlas data platform, which now accounts for 61 percent of total revenue.
            </p>
          </div>
        </div>
      )
    case 'diagram':
      return (
        <div className={card}>
          <QuarterDiagram />
        </div>
      )
    case 'notebook':
      return (
        <div className={card}>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Pin className="size-3.5 text-brand" /> Pinned to your notebook</p>
          <p className="mt-2 border-l-2 border-evidence pl-3">Revenue reached $48.2 million, up 18%. <Cite n={1} /></p>
          <p className="mt-3 flex items-center gap-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span className="flex -space-x-1.5">
              {TEAM.map(([c, bg]) => (
                <span key={c} className={cn('flex size-5 items-center justify-center rounded-full border-2 border-popover text-[9px] font-semibold text-white', bg)}>{c}</span>
              ))}
            </span>
            Three people ask this collection
          </p>
        </div>
      )
    case 'approve':
      return (
        <div className={card}>
          <p className="flex items-center gap-2 font-medium"><CalendarDays className="size-4 text-[#3b76d9]" /> Add to Google Calendar?</p>
          <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2">
            SOC 2 Type II re-certification due
            <span className="block text-xs text-muted-foreground">Tuesday 15 December 2026, all day <Cite n={1} /></span>
          </p>
          <div className="mt-3 flex gap-2">
            <span className="press-yes inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink text-xs font-medium text-ink-foreground"><Check className="size-3.5" /> Approve</span>
            <span className="inline-flex h-8 items-center rounded-lg border border-border px-3 text-xs text-muted-foreground">Cancel</span>
          </div>
        </div>
      )
    case 'where':
      return (
        <div className={cn(card, 'space-y-2.5')}>
          {WHERE.map(([id, w, q], i) => (
            <div key={id} className="stagger-in flex items-center gap-3" style={{ animationDelay: `${i * 160}ms` }}>
              <AppIcon id={id} size="sm" />
              <span className="min-w-0 leading-snug">
                <span className="block text-[11px] text-muted-foreground">{w}</span>
                <span className="block truncate">{q}</span>
              </span>
            </div>
          ))}
        </div>
      )
    case 'private':
      return (
        <div className={card}>
          <p className="flex items-center gap-2 font-medium"><LockKeyhole className="size-4 text-brand" /> Private mode is on</p>
          <p className="mt-1.5 text-muted-foreground">The model downloads once, then runs on your own graphics card. Nothing from this chat is saved.</p>
        </div>
      )
  }
}
