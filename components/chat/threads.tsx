'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { PanelLeftClose, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { dayBucket } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { btn } from '@/components/shared/brand'
import { useNewChat } from '@/components/layout/running-head'
import type { SessionItem } from '@/lib/types'

/** Your other conversations, beside this one. */
export function Threads({ active, onClose }: { active: string | null; onClose: () => void }) {
  const { sessions } = useWorkspace()
  const newChat = useNewChat()
  const groups = useMemo(() => {
    const out: [string, SessionItem[]][] = []
    for (const s of sessions.slice(0, 40)) {
      const b = dayBucket(s.updatedAt)
      const g = out.find(([k]) => k === b)
      if (g) g[1].push(s)
      else out.push([b, [s]])
    }
    return out
  }, [sessions])

  return (
    <aside aria-label="Conversations" className="threads hidden w-[270px] shrink-0 flex-col border-r border-hairline lg:flex">
      <div className="flex h-14 shrink-0 items-center gap-1 pl-5 pr-2.5">
        <h2 className="text-[14px] font-medium">Conversations</h2>
        <button onClick={newChat} className={cn(btn.icon, 'ml-auto size-8 rounded-full')} aria-label="New chat" title="New chat">
          <Plus />
        </button>
        <button onClick={onClose} className={cn(btn.icon, 'size-8 rounded-full')} aria-label="Hide conversations" title="Hide (Ctrl \)">
          <PanelLeftClose />
        </button>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-6 scrollbar-thin">
        {groups.length === 0 && <p className="px-2.5 text-[13px] leading-relaxed text-muted-foreground">What you ask is kept here.</p>}
        {groups.map(([day, items]) => (
          <section key={day} className="mb-5">
            <h3 className="px-2.5 pb-1.5 pt-1 text-[12px] text-muted-foreground">{day}</h3>
            <ul>
              {items.map((s) => {
                const on = s.id === active
                return (
                  <li key={s.id}>
                    <Link
                      href={`/chat?sessionId=${s.id}&docId=${s.documentId}`}
                      aria-current={on ? 'true' : undefined}
                      title={`${s.title}, ${s.documentName}`}
                      className={cn('block rounded-lg px-2.5 py-2 text-[13.5px] leading-snug transition-colors', on ? 'bg-accent font-medium' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground')}
                    >
                      <span className="line-clamp-2">{s.title}</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </nav>
      <Link href="/history" transitionTypes={['turn-forward']} className="shrink-0 border-t border-hairline px-5 py-3.5 text-[13px] text-muted-foreground hover:text-foreground">
        All {sessions.length || ''} conversations
      </Link>
    </aside>
  )
}
