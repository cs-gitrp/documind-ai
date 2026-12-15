'use client'

import { useEffect, useState } from 'react'
import { ArrowUpRight, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createCalendarEvent, createTask, getConnectors, getJiraProjects, getJiraSites, getLinearTeams, type TaskTarget } from '@/lib/api'
import type { ActionItem } from '@/lib/types'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { btn } from '@/components/shared/brand'
import { AppIcon } from './app-icon'

type App = 'linear' | 'atlassian' | 'calendar'
const NAME: Record<App, string> = { linear: 'Linear', atlassian: 'Jira', calendar: 'Google Calendar' }
export const APP_NAME = NAME
/** The tool each app's "create" rule is stored under. */
const CREATE_TOOL: Record<App, string> = { linear: 'save_issue', atlassian: 'createJiraIssue', calendar: 'create' }
const LENGTHS = [15, 30, 45, 60, 90, 120]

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
  const [teams, setTeams] = useState<TaskTarget[] | null>(null)
  const [sites, setSites] = useState<TaskTarget[] | null>(null)
  const [projects, setProjects] = useState<{ key: string; name: string }[] | null>(null)
  const [team, setTeam] = useState('')
  const [site, setSite] = useState('')
  const [project, setProject] = useState('')
  const [start, setStart] = useState('')         // Calendar: empty means all day
  const [minutes, setMinutes] = useState(30)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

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

  useEffect(() => {
    if (!open) return
    setLoadError(null)
    if (app === 'linear' && teams === null) {
      getLinearTeams()
        .then((r) => {
          setTeams(r.teams)
          setTeam((t) => t || r.teams[0]?.id || '')
        })
        .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list your Linear teams'))
    }
    if (app === 'atlassian' && sites === null) {
      getJiraSites()
        .then((r) => {
          setSites(r.sites)
          setSite((s) => s || r.sites[0]?.id || '')
        })
        .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list your Jira sites'))
    }
  }, [open, app, teams, sites])

  useEffect(() => {
    if (app !== 'atlassian' || !site) return
    setProjects(null)
    getJiraProjects(site)
      .then((r) => {
        setProjects(r.projects)
        setProject(r.projects[0]?.key || '')
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Couldn’t list the Jira projects'))
  }, [app, site])

  const ready = title.trim() && (app === 'linear' ? !!team : app === 'calendar' ? !!due : !!(site && project))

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
        ...(app === 'linear' ? { team } : { site, project }),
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
          <DialogTitle className="text-base font-semibold">{apps.length === 1 && app === 'calendar' ? 'Add to Google Calendar' : 'Send to a work app'}</DialogTitle>
          <DialogDescription className="text-xs">Check it before it’s created. You can change anything.</DialogDescription>
        </div>
        {apps.length > 1 && (
          <div role="radiogroup" aria-label="App" className={cn('grid gap-2', apps.length > 2 ? 'grid-cols-3' : 'grid-cols-2')}>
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
        {loadError && <p className="text-sm text-destructive">{loadError}</p>}
        {app === 'calendar' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <label className="col-span-2 block text-xs font-medium text-muted-foreground sm:col-span-1">
              Date
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={cn(field, 'mt-1')} />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Time
              <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={cn(field, 'mt-1')} />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Length
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} disabled={!start} className={cn(field, 'mt-1')}>
                {LENGTHS.map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>)}
              </select>
            </label>
            <p className="col-span-2 text-[11px] text-muted-foreground sm:col-span-3">
              {!due
                ? item.due ? `The document says “${item.due}” without an exact date; choose one.` : 'Choose a date.'
                : start ? `On your main calendar, in your time zone (${Intl.DateTimeFormat().resolvedOptions().timeZone}).` : 'All day on your main calendar. Add a time to make it a meeting.'}
            </p>
          </div>
        ) : app === 'linear' ? (
          <label className="block text-xs font-medium text-muted-foreground">
            Team
            <select value={team} onChange={(e) => setTeam(e.target.value)} className={cn(field, 'mt-1')} disabled={!teams}>
              {!teams && <option>Loading…</option>}
              {teams?.map((t) => <option key={t.id} value={t.id}>{t.name}{t.key ? ` (${t.key})` : ''}</option>)}
            </select>
          </label>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted-foreground">
              Site
              <select value={site} onChange={(e) => setSite(e.target.value)} className={cn(field, 'mt-1')} disabled={!sites}>
                {!sites && <option>Loading…</option>}
                {sites?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Project
              <select value={project} onChange={(e) => setProject(e.target.value)} className={cn(field, 'mt-1')} disabled={!projects}>
                {!projects && <option>Loading…</option>}
                {projects?.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
              </select>
            </label>
          </div>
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
          <label className={cn('block text-xs font-medium text-muted-foreground sm:w-40', app === 'calendar' && 'hidden')}>
            Due date
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={cn(field, 'mt-1')} />
            {!item.date && item.due && <span className="mt-1 block text-[11px] font-normal">No exact date in the document; set one if you like.</span>}
          </label>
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
