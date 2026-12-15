'use client'

import { useEffect, useState } from 'react'
import { getConnectors } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AppIcon } from './app-icon'
import { getNotionInChat, setNotionInChat } from './save-to-notion'

/** Connected apps a chat can read (Notion, Linear, Jira and Confluence), shared by every chat on the page. */
let cached: string[] | null = null
export function useConnectedApps(): string[] {
  const [apps, setApps] = useState<string[]>(cached ?? [])
  useEffect(() => {
    if (cached) return
    getConnectors().then((d) => {
      cached = (d?.connectors ?? []).filter((c) => ['notion', 'linear', 'atlassian', 'calendar', 'github'].includes(c.id) && c.connected).map((c) => c.id)
      setApps(cached)
    })
  }, [])
  return apps
}

/**
 * The composer's apps switch: on, answers may also look in your connected apps when your documents don't cover a
 * question (and cite what they use); off, the chat stays with your documents and the web.
 */
export function AppsChip({ apps, on, onChange }: { apps: string[]; on: boolean; onChange: (on: boolean) => void }) {
  const names = apps.map((a) => (a === 'atlassian' ? 'Jira' : a === 'calendar' ? 'Calendar' : a === 'github' ? 'GitHub' : a[0].toUpperCase() + a.slice(1))).join(', ')
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      title={on ? `Answers can also look in ${names} (click to turn off)` : `${names} off for chats (click to turn on)`}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors',
        on ? 'border-border bg-card text-foreground shadow-soft' : 'border-dashed border-border text-muted-foreground',
      )}
    >
      <span className={cn('flex -space-x-1.5', !on && 'opacity-50 grayscale')}>
        {apps.slice(0, 3).map((a) => (
          <AppIcon key={a} id={a} size="sm" className="size-5 rounded-md shadow-none ring-2 ring-card [&_svg]:size-3" />
        ))}
      </span>
      <span className="hidden sm:inline">Apps</span>
      <span className={cn('size-1.5 rounded-full', on ? 'bg-success' : 'bg-muted-foreground/40')} />
    </button>
  )
}

/** Kept for the Notion-only name used before: the same switch. */
export const NotionChip = ({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) => <AppsChip apps={['notion']} on={on} onChange={onChange} />

export function useNotionInChat(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true)
  useEffect(() => setOn(getNotionInChat()), [])
  return [on, (v: boolean) => {
    setNotionInChat(v)
    setOn(v)
  }]
}
