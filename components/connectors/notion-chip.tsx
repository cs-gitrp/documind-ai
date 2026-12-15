'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { NotionMark } from './app-icon'
import { getNotionInChat, setNotionInChat } from './save-to-notion'

/**
 * The composer's Notion switch: on, answers may look in your Notion when this document doesn't cover a question
 * (and cite the page); off, this browser's chats stay with the document and the web.
 */
export function NotionChip({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      title={on ? 'Answers can also look in your Notion (click to turn off)' : 'Notion is off for chats (click to turn on)'}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors',
        on ? 'border-border bg-card text-foreground shadow-soft' : 'border-dashed border-border text-muted-foreground',
      )}
    >
      <NotionMark className={cn('size-4', !on && 'opacity-50 grayscale')} />
      <span className="hidden sm:inline">Notion</span>
      <span className={cn('size-1.5 rounded-full', on ? 'bg-success' : 'bg-muted-foreground/40')} />
    </button>
  )
}

export function useNotionInChat(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true)
  useEffect(() => setOn(getNotionInChat()), [])
  return [on, (v: boolean) => {
    setNotionInChat(v)
    setOn(v)
  }]
}
