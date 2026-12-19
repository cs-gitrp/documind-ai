'use client'

import Link from 'next/link'
import { ArrowRight, Download, Eye, PenLine, Plug } from 'lucide-react'
import type { ConnectorInfo, ConnectorTool } from '@/lib/api'
import { timeAgo } from '@/lib/format'
import { cn } from '@/lib/utils'
import { btn } from '@/components/shared/brand'
import { AppIcon } from './app-icon'
import { CORDS, type Look } from './board'
import { lookOf } from './patch-board'

type Kind = ConnectorTool['kind']

/** What each app does with DocuMind, where the app itself doesn't list its tools here. */
const DOES: Record<string, Kind[]> = {
  drive: ['import'], dropbox: ['import'], web: ['import'], extension: ['read', 'import'], assistants: ['read'], telegram: ['read', 'import'],
  linear: ['read', 'act'], atlassian: ['read', 'act'], slack: ['act'], claude: ['read'], chatgpt: ['read'], gmail: ['read', 'import'], docs: ['read', 'import'],
}
const KIND: Record<Kind, { word: string; icon: typeof Eye; hint: string }> = {
  read: { word: 'Reads', icon: Eye, hint: 'DocuMind can look in it to answer you' },
  import: { word: 'Brings in', icon: Download, hint: 'Things from it can join your library' },
  act: { word: 'Adds, with your yes', icon: PenLine, hint: 'DocuMind can add something to it, and asks you every time' },
}

/** Something to try. `ask` is a question DocuMind can really answer from that app; `go` is a page; neither opens the app's panel. */
const TRY: Record<string, { text: string; ask?: string; go?: string }> = {
  notion: { text: '“What’s in my Notion?”', ask: 'What’s in my Notion?' },
  calendar: { text: '“What’s on my calendar this week?”', ask: 'What’s on my calendar this week?' },
  linear: { text: '“What’s open in Linear?”', ask: 'What’s open in Linear?' },
  atlassian: { text: '“Which Jira tasks are still open?”', ask: 'Which Jira tasks are still open?' },
  github: { text: '“Which GitHub issues are open?”', ask: 'Which GitHub issues are open?' },
  drive: { text: 'Pick a file from Drive', go: '/documents?upload=1' },
  dropbox: { text: 'Pick a file from Dropbox', go: '/documents?upload=1' },
  web: { text: 'Paste a link', go: '/documents?upload=1' },
  extension: { text: 'Link the extension' },
  assistants: { text: 'Connect an assistant' },
  telegram: { text: 'Link your phone' },
  gmail: { text: 'See how it works in Gmail' },
  docs: { text: 'See how it works in Docs' },
}

const GROUPS: { look: Look; also?: Look; title: string; note: string }[] = [
  { look: 'on', title: 'Plugged in', note: 'DocuMind looks in these while it answers you.' },
  { look: 'loose', also: 'soon', title: 'Ready to plug in', note: 'One sign-in each. Nothing to set up.' },
  { look: 'builtin', title: 'Already built in', note: 'No sign-in: use them whenever you like.' },
]

export function Tags({ connectors, colour, onSelect }: { connectors: ConnectorInfo[]; colour: (id: string) => string; onSelect: (id: string) => void }) {
  return (
    <div className="space-y-24">
      {GROUPS.map((g) => {
        const list = connectors.filter((c) => lookOf(c) === g.look)
        const count = list.length
        list.push(...connectors.filter((c) => lookOf(c) === g.also))
        if (!list.length) return null
        return (
          <section key={g.look} aria-label={g.title}>
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
              <h2 className="font-display text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)]">
                {count ? g.title : 'On its way'} {count > 0 && <span className="ml-1 text-[0.55em] font-normal tabular-nums text-muted-foreground">{count}</span>}
              </h2>
              <p className="text-[15px] text-muted-foreground">{count ? g.note : 'Not here yet.'}</p>
            </div>
            <ul className="tags mt-[4.75rem]" data-five={list.length === 5 || undefined}>
              {list.map((c) => (
                <Tag key={c.id} c={c} look={lookOf(c)} colour={colour(c.id)} onOpen={() => onSelect(c.id)} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function Tag({ c, look, colour, onOpen }: { c: ConnectorInfo; look: Look; colour: string; onOpen: () => void }) {
  const does = c.tools.length ? [...new Set(c.tools.map((t) => t.kind))] : (DOES[c.id] ?? [])
  const idea = TRY[c.id]
  const linked = look === 'on' && c.id === 'telegram'
  return (
    <li className="hang" data-state={look} style={look === 'on' || look === 'builtin' ? { ['--cord' as string]: colour } : undefined}>
      <div className={cn('tag', look === 'on' && 'sheet')}>
        <button className="tag-open" onClick={onOpen} aria-label={`${c.name}: details and rules`} />
        <div className="flex items-center justify-between gap-3">
          <AppIcon id={c.id} size="lg" className="pointer-events-none" />
          <span className={cn('text-right text-[13px] leading-snug', look === 'on' ? 'text-foreground' : c.expired ? 'font-medium text-brand' : 'text-muted-foreground')}>
            {look === 'on' ? (c.last_used_at ? `Used ${timeAgo(new Date(c.last_used_at))}` : 'Connected') : c.expired ? 'Sign-in ran out' : look === 'loose' ? 'Not connected' : look === 'soon' ? 'Coming' : 'Built in'}
            {look === 'on' && c.label && <span className="block max-w-36 truncate text-muted-foreground">{c.label}</span>}
          </span>
        </div>
        <h3 className="mt-5 font-display text-[1.5rem] leading-tight">{c.name}</h3>
        <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{c.summary}</p>

        <div className="mt-auto pt-5">
          {look === 'loose' ? (
            <button onClick={onOpen} className={cn(btn.accent, 'relative')}>
              <Plug /> {c.expired ? 'Reconnect' : 'Connect'} {c.id === 'atlassian' ? 'Jira' : c.name}
            </button>
          ) : look === 'on' && idea?.ask ? (
            <Link href={`/chat?q=${encodeURIComponent(idea.ask)}&new=1`} onClick={() => sessionStorage.removeItem('documind_session_id')} className="relative inline font-[family-name:var(--font-newsreader)] text-[1.18rem] italic leading-snug">
              <Onward text={idea.text} />
            </Link>
          ) : idea && look !== 'soon' && !linked ? (
            idea.go ? (
              <Link href={idea.go} className="relative inline text-[15px] font-medium">
                <Onward text={idea.text} />
              </Link>
            ) : (
              <button onClick={onOpen} className="relative inline text-left text-[15px] font-medium">
                <Onward text={idea.text} />
              </button>
            )
          ) : null}
          {does.length > 0 && (
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-[13px] text-muted-foreground">
              {does.map((k) => {
                const K = KIND[k]
                return (
                  <span key={k} className="inline-flex items-center gap-1.5" title={K.hint}>
                    <K.icon className={cn('size-3.5', k === 'act' && 'text-brand')} /> {K.word}
                  </span>
                )
              })}
            </p>
          )}
        </div>
      </div>
    </li>
  )
}

/** A line and its arrow, which never wraps to a line of its own. */
function Onward({ text }: { text: string }) {
  const cut = text.lastIndexOf(' ') + 1
  return (
    <>
      <span className="tag-try">{text.slice(0, cut)}</span>
      <span className="whitespace-nowrap">
        <span className="tag-try">{text.slice(cut)}</span> <ArrowRight className="inline size-4 align-[-0.12em]" />
      </span>
    </>
  )
}

/** The same cord for an app everywhere on the page. */
export const cordOf = (all: ConnectorInfo[]) => (id: string) => CORDS[Math.max(0, all.findIndex((c) => c.id === id)) % CORDS.length]
