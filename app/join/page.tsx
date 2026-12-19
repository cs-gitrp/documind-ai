'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { acceptInvite, lastTeamName, previewInvite, rememberTeamName, type InvitePreview } from '@/lib/team'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { LogoMark, btn } from '@/components/shared/brand'

/** 2.3: what an invite link opens. The token is after "#", so it never reaches a server's logs. */
export default function JoinPage() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [invite, setInvite] = useState<InvitePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)

  useEffect(() => {
    const read = () => {
      const t = window.location.hash.slice(1)
      setToken(t)
      setInvite(null)
      setError(t ? null : 'This link is incomplete. Ask for it again, and copy all of it.')
      if (t) {
        previewInvite(t)
          .then((p) => (p.collectionId ? router.replace(`/collections/${p.collectionId}`) : setInvite(p)))
          .catch((e) => setError(e instanceof Error ? e.message : 'This invite couldn’t be opened.'))
      }
    }
    setName(lastTeamName())
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [router])

  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setRefused(null)
    try {
      const id = await acceptInvite(token, name)
      rememberTeamName(name.trim())
      router.replace(`/collections/${id}`)
    } catch (err) {
      setRefused(err instanceof Error ? err.message : 'That didn’t work. Try again.')
      setBusy(false)
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <div className="hero-rules pointer-events-none absolute inset-0" aria-hidden="true" />
      <Link href="/" className="relative mb-9 inline-flex items-center gap-2.5 text-[15px] font-semibold">
        <LogoMark className="size-8" /> DocuMind
      </Link>
      <div className="sheet drop-in relative w-full max-w-md rounded-[5px] p-8 shadow-float sm:p-10">
        {error ? (
          <div className="text-center">
            <h1 className="font-display text-[1.9rem]">This invite doesn’t work</h1>
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
            <Link href="/" className={cn(btn.secondary, 'mt-5')}>
              Go to DocuMind
            </Link>
          </div>
        ) : !invite ? (
          <div className="space-y-3" aria-busy="true" aria-label="Opening the invite">
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-7 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-9 animate-pulse rounded-lg bg-muted" />
          </div>
        ) : (
          <form onSubmit={join}>
            <p className="text-sm text-muted-foreground">{invite.invitedBy === 'Owner' ? 'You’re invited' : `${invite.invitedBy} invites you`} to</p>
            <h1 className="mt-2 break-words font-display text-[clamp(2rem,1.5rem+2vw,2.8rem)]">
              {invite.name}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {plural(invite.documents, 'document')} · {invite.members === 1 ? '1 person' : `${invite.members} people`}
            </p>
            <p className="mt-4 text-sm leading-relaxed">
              You’ll be able to read its documents, ask questions across them and comment
              {invite.role === 'editor' ? ', and add documents of your own' : ''}.
            </p>
            <label className="mt-4 block">
              <span className="text-xs text-muted-foreground">Your name, as the others will see it</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={40}
                required
                autoFocus
                autoComplete="name"
                className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-ink/40"
              />
            </label>
            {refused && (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {refused}
              </p>
            )}
            <button type="submit" disabled={busy || !name.trim()} className={cn(btn.primary, 'mt-5 !h-12 w-full text-[15px] disabled:pointer-events-none disabled:opacity-50')}>
              {busy && <Loader2 className="size-4 animate-spin" />} Join
            </button>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              No account needed. {invite.role === 'editor' ? 'Only the documents you add here are shared; the rest of your library stays yours alone.' : 'Nothing in your own library is shared.'} Your chats stay yours alone.
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
