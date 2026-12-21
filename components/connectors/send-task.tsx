'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createCalendarEvent, createTask, getConnectors } from '@/lib/api'
import type { ActionItem } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { btn } from '@/components/shared/brand'
import { AppIcon } from './app-icon'
import { TaskTargetFields, useTaskTargets } from './task-targets'
import { Choice } from '@/components/ui/choice'
import { DateField } from '@/components/ui/date-field'

type App = 'linear' | 'atlassian' | 'github' | 'calendar'
const NAME: Record<App, string> = { linear: 'Linear', atlassian: 'Jira', github: 'GitHub', calendar: 'Google Calendar' }
export const APP_NAME = NAME
/** The tool each app's "create" rule is stored under. */
const CREATE_TOOL: Record<App, string> = { linear: 'save_issue', atlassian: 'createJiraIssue', github: 'issue', calendar: 'create' }
const LENGTHS = [15, 30, 45, 60, 90, 120]
/** Every quarter of an hour, from 7 in the morning round to 6:45 the next. */
const TIMES = [
  { value: '', label: 'All day' },
  ...Array.from({ length: 96 }, (_, i) => {
    const m = (i * 15 + 7 * 60) % 1440
    const at = new Date(2024, 0, 1, Math.floor(m / 60), m % 60)
    return {
      value: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`,
      label: at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
    }
  }),
]

/** Which work apps this browser's owner has connected (and hasn't switched creating off in). */
let cached: App[] | null = null
export function useWorkApps(): App[] {
  const [apps, setApps] = useState<App[]>(cached ?? [])
  useEffect(() => {
    if (cached) return
    getConnectors().then((d) => {
      const on = (d?.connectors ?? [])
        .filter((c) => c.id in CREATE_TOOL && c.connected)
        .filter((c) => c.rules?.[CREATE_TOOL[c.id as App]] !== 'off')
        .map((c) => c.id as App)
      cached = on
      setApps(on)
    })
  }, [])
  return apps
}

const sentKey = (docId: string) => `documind_actions_sent:${docId}`
export function sentFor(docId: string): Record<string, { app: App; key: string | null; url: string | null }> {
  try {
    return JSON.parse(localStorage.getItem(sentKey(docId)) || '{}')
  } catch {
    return {}
  }
}

/**
 * Send one action item to Linear or Jira. The preview is the approval: nothing is created until the person
 * presses Create, and every field can be edited first.
 */
export function SendTaskDialog({
  item,
  docId,
  filename,
  apps,
  open,
  onOpenChange,
  onSent,
}: {
  item: ActionItem
  docId: string
  filename: string
  apps: App[]
  open: boolean
  onOpenChange: (o: boolean) => void
  onSent: () => void
}) {
  const [app, setApp] = useState<App>(apps[0] ?? 'linear')
  const [title, setTitle] = useState('')
  const [desc, setDesc] = useState('')
  const [due, setDue] = useState('')
  const [start, setStart] = useState('')         // Calendar: empty means all day
  const [minutes, setMinutes] = useState(30)
  const [busy, setBusy] = useState(false)
  const t = useTaskTargets(app, open)

  useEffect(() => {
    if (!open) return
    setApp(apps[0] ?? 'linear')
    setTitle((item.who ? `${item.who}: ` : '') + item.text.replace(/\s+/g, ' ').slice(0, 200))
    const pages = [...new Set(item.cites.map((c) => c.page))].join(', ')
    setDesc(
      `${item.text}\n\nFrom “${filename}”${pages ? `, page ${pages}` : ''}.${item.due && !item.date ? `\nThe document says: “${item.due}”.` : ''}${item.support ? `\n\n> ${item.support.replace(/\s+/g, ' ').slice(0, 400)}` : ''}\n\n_Created from DocuMind after approval._`,
    )
    setDue(item.date ?? '')
    setStart('')
    setMinutes(30)
  }, [open, item, filename, apps])

  const ready = title.trim() && (app === 'calendar' ? !!due : t.ready)

  const approve = async () => {
    setBusy(true)
    try {
      if (app === 'calendar') {
        const ev = await createCalendarEvent({
          title: title.trim(),
          description: desc,
          date: due,
          start: start || null,
          minutes,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
        const sent = sentFor(docId)
        sent[item.id] = { app, key: 'Event', url: ev.url }
        localStorage.setItem(sentKey(docId), JSON.stringify(sent))
        onSent()
        onOpenChange(false)
        toast.success('Added to Google Calendar', {
          action: ev.url ? { label: 'Open', onClick: () => window.open(ev.url!, '_blank', 'noopener') } : undefined,
        })
        return
      }
      const made = await createTask(app, {
        title: title.trim(),
        description: desc,
        due: due || null,
        ...t.body,
      })
      const sent = sentFor(docId)
      sent[item.id] = { app, key: made.key, url: made.url }
      localStorage.setItem(sentKey(docId), JSON.stringify(sent))
      onSent()
      onOpenChange(false)
      toast.success(`Created in ${NAME[app]}${made.key ? `: ${made.key}` : ''}`, {
        action: made.url ? { label: 'Open', onClick: () => window.open(made.url!, '_blank', 'noopener') } : undefined,
      })
    } catch (e) {
      toast.error(`${NAME[app]} didn’t create it`, { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }

  const field = 'h-10 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ink/40 sm:text-sm'
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <div>
          <DialogTitle>{apps.length === 1 && app === 'calendar' ? 'Add to Google Calendar' : 'Send to a work app'}</DialogTitle>
          <DialogDescription className="text-xs">Check it before it’s created. You can change anything.</DialogDescription>
        </div>
        {apps.length > 1 && (
          <div role="radiogroup" aria-label="App" className={cn('grid gap-2', apps.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : apps.length > 2 ? 'grid-cols-3' : 'grid-cols-2')}>
            {apps.map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={app === a}
                onClick={() => setApp(a)}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border p-2.5 text-left text-sm font-medium transition-colors',
                  app === a ? 'border-ink bg-card shadow-soft' : 'border-border text-muted-foreground hover:text-foreground',
                )}
              >
                <AppIcon id={a} size="sm" className="shadow-none" /> <span className="truncate">{a === 'calendar' ? 'Calendar' : NAME[a]}</span>
              </button>
            ))}
          </div>
        )}
        {t.loadError && <p className="text-sm text-destructive">{t.loadError}</p>}
        {app === 'calendar' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="col-span-2 block text-xs font-medium text-muted-foreground sm:col-span-1">
              Date
              <DateField label="Date" value={due} onChange={setDue} className="mt-1 font-normal" />
            </div>
            <div className="block text-xs font-medium text-muted-foreground">
              Time
              <Choice label="Time" value={start} onChange={setStart} options={TIMES} className="mt-1 font-normal text-foreground" />
            </div>
            <div className="block text-xs font-medium text-muted-foreground">
              Length
              <Choice
                label="Length"
                value={String(minutes)}
                onChange={(m) => setMinutes(Number(m))}
                disabled={!start}
                options={LENGTHS.map((m) => ({ value: String(m), label: m < 60 ? `${m} min` : `${m / 60} h` }))}
                className="mt-1 font-normal text-foreground"
              />
            </div>
            <p className="col-span-2 text-[11px] text-muted-foreground sm:col-span-3">
              {!due
                ? item.due ? `The document says “${item.due}” without an exact date; choose one.` : 'Choose a date.'
                : start ? `On your main calendar, in your time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).` : 'All day on your main calendar. Add a time to make it a meeting.'}
            </p>
          </div>
        ) : (
          <TaskTargetFields app={app} t={t} />
        )}
        <label className="block text-xs font-medium text-muted-foreground">
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={250} className={cn(field, 'mt-1')} />
        </label>
        <div className={cn('grid gap-2', app !== 'calendar' && 'sm:grid-cols-[1fr_auto]')}>
          <label className="block text-xs font-medium text-muted-foreground">
            Description
            <textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={6} className="mt-1 w-full resize-y rounded-lg border border-input bg-card px-3 py-2 text-xs leading-relaxed outline-none focus-visible:border-ink/40" />
          </label>
          <div className={cn('block text-xs font-medium text-muted-foreground sm:w-40', app === 'calendar' && 'hidden')}>
            Due date
            <DateField label="Due date" value={due} onChange={setDue} className="mt-1 font-normal" />
            {!item.date && item.due && <span className="mt-1 block text-[11px] font-normal">No exact date in the document; set one if you like.</span>}
          </div>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" /> DocuMind creates it only now, from your click.
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => onOpenChange(false)} disabled={busy} className={btn.secondary}>Cancel</button>
          <button onClick={approve} disabled={busy || !ready} className={btn.accent}>
            {busy ? <Loader2 className="animate-spin" /> : <ArrowUpRight />} {app === 'calendar' ? 'Add to Calendar' : `Create in ${NAME[app]}`}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
