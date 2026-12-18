'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Link2, Loader2, Share2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createInvite, getTeam, inviteUrl, lastTeamName, rememberTeamName, removeMember, revokeInvite, setMemberRole, setTeamName, type Team } from '@/lib/team'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { btn } from '@/components/shared/brand'
import { useConfirm } from '@/components/shared/confirm'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

const ROLES = {
  viewer: { label: 'Can view', hint: 'Read the documents, ask questions and comment' },
  editor: { label: 'Can edit', hint: 'All that, and add their own documents' },
} as const

type Role = keyof typeof ROLES

const message = (e: unknown) => (e instanceof Error ? e.message : undefined)

/** Somebody's initial in a circle, always the same colour for the same name. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  // spread by the golden angle, so similar names still get clearly different colours
  const hue = Math.round(([...name].reduce((h, ch) => (h * 31 + ch.codePointAt(0)!) % 9973, 7) * 137.508) % 360)
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold uppercase', className)}
      style={{ background: `oklch(0.62 0.12 ${hue} / 0.18)`, color: `color-mix(in oklab, oklch(0.6 0.15 ${hue}) 70%, var(--foreground))` }}
    >
      {[...name.trim()][0] ?? '?'}
    </span>
  )
}

/** 2.3: share a collection: who is in it, and links that let people in. */
export function ShareDialog({
  id,
  collectionName,
  documents,
  open,
  onOpenChange,
  onChanged,
}: {
  id: string
  collectionName: string
  documents: number
  open: boolean
  onOpenChange: (o: boolean) => void
  /** people joined, left or changed: the page reloads what it shows */
  onChanged: () => void
}) {
  const confirm = useConfirm()
  const [team, setTeam] = useState<Team | null>(null)
  const [name, setName] = useState('')
  const [role, setRole] = useState<Role>('viewer')
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => getTeam(id).then(setTeam).catch(() => {}), [id])
  useEffect(() => {
    if (!open) return
    setLink(null)
    setCopied(false)
    setName(lastTeamName())
    load()
  }, [open, load])

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast.error(what, { description: message(e) })
    } finally {
      setBusy(false)
    }
  }

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* no clipboard permission: the link is there to select */
    }
  }

  const makeLink = () =>
    run('Could not make a link', async () => {
      if (!team?.named) {
        setTeam(await setTeamName(id, name))
        rememberTeamName(name.trim())
      }
      const url = inviteUrl((await createInvite(id, role)).token)
      setLink(url)
      await copy(url)
      await load()
    })

  const kick = async (memberId: string, who: string) => {
    const ok = await confirm({
      title: `Remove ${who}?`,
      description: 'They lose access at once, and any documents they added leave with them. Every open invite link is turned off too, so they can’t use one to come back.',
      confirmLabel: 'Remove',
      destructive: true,
    })
    if (!ok) return
    await run('Could not remove them', async () => {
      await removeMember(id, memberId)
      setLink(null)
      await load()
      onChanged()
    })
  }

  const needsName = team !== null && !team.named

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] gap-5 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-6 font-display text-xl">Share “{collectionName}”</DialogTitle>
          <DialogDescription>
            People you invite can read everything in it{documents ? ` (${plural(documents, 'document')} now)` : ''}, ask questions and comment. Each person’s
            chats and pins stay their own.
          </DialogDescription>
        </DialogHeader>

        {/* ── Invite ── */}
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            makeLink()
          }}
        >
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="sr-only">What people with the link can do</legend>
            {(Object.keys(ROLES) as Role[]).map((r) => (
              <label
                key={r}
                className={cn(
                  'cursor-pointer rounded-lg border p-3 transition-colors has-focus-visible:outline-2',
                  role === r ? 'border-ink bg-muted/40' : 'border-border hover:bg-muted/30',
                )}
              >
                <input
                  type="radio"
                  name="role"
                  className="sr-only"
                  checked={role === r}
                  onChange={() => {
                    setRole(r)
                    setLink(null)
                  }}
                />
                <span className="flex items-center justify-between text-sm font-medium">
                  {ROLES[r].label} {role === r && <Check className="size-4" aria-hidden="true" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{ROLES[r].hint}</span>
              </label>
            ))}
          </fieldset>

          {needsName && (
            <label className="block">
              <span className="text-xs text-muted-foreground">Your name, as they’ll see it</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                required
                autoComplete="name"
                placeholder="e.g. Asha"
                className="mt-1 h-9 w-full rounded-lg border border-input bg-card px-3 text-sm outline-none focus:border-ink/40"
              />
            </label>
          )}

          {link ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
              <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Invite link" className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
              <button type="button" onClick={() => copy(link)} className={cn(btn.ghost, 'h-7 px-2 text-xs')}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          ) : (
            <button type="submit" disabled={busy || !team || (needsName && !name.trim())} className={cn(btn.primary, 'w-full disabled:pointer-events-none disabled:opacity-50')}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />} Copy an invite link
            </button>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Anyone with the link can join for 7 days, so send it only to people you trust with these documents. They can copy and keep what they read: removing
            someone stops further access, not what they’ve already saved.
          </p>
        </form>

        {/* ── People ── */}
        <section aria-label="People" className="border-t border-border pt-4">
          <h3 className="label-mono mb-2">People{team ? ` · ${team.members.length}` : ''}</h3>
          {!team ? (
            <div className="h-9 animate-pulse rounded-lg bg-muted" />
          ) : (
            <ul className="space-y-1">
              {team.members.map((m, i) => (
                <li key={m.id ?? i} className="flex h-9 items-center gap-2.5">
                  <Avatar name={m.name} />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {m.name}
                    {m.you && <span className="text-muted-foreground"> (you)</span>}
                  </span>
                  {m.role === 'owner' ? (
                    <span className="text-xs text-muted-foreground">Owner</span>
                  ) : (
                    <>
                      <select
                        value={m.role}
                        disabled={busy}
                        aria-label={`What ${m.name} can do`}
                        onChange={(e) =>
                          run('Could not change that', async () => {
                            setTeam(await setMemberRole(id, m.id!, e.target.value as Role))
                          })
                        }
                        className="h-7 rounded-md border border-transparent bg-transparent text-xs text-muted-foreground outline-none hover:border-border focus-visible:border-border"
                      >
                        <option value="viewer">Can view</option>
                        <option value="editor">Can edit</option>
                      </select>
                      <button onClick={() => kick(m.id!, m.name)} disabled={busy} className={btn.iconSm} aria-label={`Remove ${m.name}`} title={`Remove ${m.name}`}>
                        <X />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!!team?.invites.length && (
            <>
              <h3 className="label-mono mb-1 mt-4">Open links · {team.invites.length}</h3>
              <ul>
                {team.invites.map((i) => (
                  <li key={i.id} className="flex h-8 items-center gap-2 text-xs text-muted-foreground">
                    <span className="flex-1">
                      {ROLES[i.role].label} · {i.uses ? `used ${plural(i.uses, 'time')}` : 'not used yet'} · until {i.expiresAt.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                    </span>
                    <button
                      disabled={busy}
                      onClick={() =>
                        run('Could not turn it off', async () => {
                          await revokeInvite(id, i.id)
                          setLink(null)
                          await load()
                        })
                      }
                      className="rounded px-1.5 py-0.5 hover:bg-muted hover:text-foreground"
                    >
                      Turn off
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </DialogContent>
    </Dialog>
  )
}

/** The header's share button (owner) or who you're sharing with (members). */
export function ShareButton({ role, people, onClick }: { role: string; people: number; onClick: () => void }) {
  if (role !== 'owner') return null
  return (
    <button onClick={onClick} className={btn.secondary}>
      <Share2 className="size-4" /> Share
      {people > 0 && <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground">{people}</span>}
    </button>
  )
}
