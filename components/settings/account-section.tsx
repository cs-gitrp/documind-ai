'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bot, Loader2, LogOut, Puzzle, Trash2, UserRound } from 'lucide-react'
import { signIn, signOut } from 'next-auth/react'
import { toast } from 'sonner'
import { forgetAccount, useAccount } from '@/lib/account'
import { deleteAccount, getAccount, revokeDeviceLink, type DeviceLink } from '@/lib/api'
import { GithubIcon } from '@/components/shared/brand'
import { useConfirm } from '@/components/shared/confirm'

export function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className ?? 'size-4'} aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.29h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.27v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.59 1.8l3.43-3.43A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4 3.1C6.22 6.86 8.87 4.75 12 4.75Z" />
    </svg>
  )
}

const PROVIDER_LABEL: Record<string, string> = { google: 'Google', github: 'GitHub' }

const SIGN_IN_ERRORS: Record<string, string> = {
  AccessDenied: 'Sign-in was cancelled.',
  Configuration: 'Sign-in isn’t set up correctly on this server.',
}

function when(iso: string | null) {
  if (!iso) return 'never'
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A1: optional sign-in. Anonymous use is unchanged; signing in keeps the library on every device. */
export function AccountSection() {
  const account = useAccount()
  const confirm = useConfirm()
  const [links, setLinks] = useState<DeviceLink[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const err = new URLSearchParams(window.location.search).get('error')
    if (err) {
      toast.error('Sign-in didn’t finish', { description: SIGN_IN_ERRORS[err] ?? 'Try again in a moment.' })
      window.history.replaceState(null, '', window.location.pathname + window.location.hash)
    }
  }, [])

  const loadLinks = useCallback(() => {
    getAccount()
      .then((a) => setLinks(a.links ?? []))
      .catch(() => setLinks([]))
  }, [])

  useEffect(() => {
    if (account.status === 'signed_in') loadLinks()
  }, [account.status, loadLinks])

  if (account.status === 'loading') {
    return <div className="h-24 animate-pulse rounded-2xl border border-border bg-card" aria-label="Loading account" />
  }

  if (account.status === 'anonymous') {
    return (
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Sign in to see the same documents, chats and share links on every device. Everything you’ve added in this browser
          moves into your account. You don’t need an account: DocuMind works the same without one.
        </p>
        <div className="flex flex-wrap gap-2">
          {account.providers.map((p) => (
            <button
              key={p}
              onClick={() => {
                setBusy(p)
                void signIn(p, { redirectTo: window.location.pathname })
              }}
              disabled={busy !== null}
              className="inline-flex h-10 items-center gap-2.5 rounded-lg border border-border bg-background px-4 text-sm font-medium shadow-soft transition hover:border-ink/25 disabled:opacity-60"
            >
              {busy === p ? <Loader2 className="size-4 animate-spin" /> : p === 'google' ? <GoogleIcon /> : <GithubIcon />}
              Continue with {PROVIDER_LABEL[p]}
            </button>
          ))}
        </div>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          DocuMind keeps only a fingerprint of your email (a one-way hash), never the address itself, and no access to
          your Google or GitHub account.
        </p>
      </div>
    )
  }

  if (account.status !== 'signed_in') return null
  const { user } = account

  const out = async () => {
    setBusy('signout')
    forgetAccount()
    await signOut({ redirect: false })
    window.location.reload()
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Delete your account?',
      description:
        'Every document, chat, share link and linked device in your account is permanently deleted, then you’re signed out. This cannot be undone.',
      confirmLabel: 'Delete my account',
      destructive: true,
    })
    if (!ok) return
    setBusy('delete')
    try {
      const r = await deleteAccount()
      forgetAccount()
      await signOut({ redirect: false })
      toast.success('Your account was deleted', {
        description: `${r.deleted.documents} documents and ${r.deleted.sessions} chats removed.`,
      })
      setTimeout(() => window.location.reload(), 1200)
    } catch (e) {
      setBusy(null)
      toast.error('Could not delete your account', { description: e instanceof Error ? e.message : undefined })
    }
  }

  const unlink = async (link: DeviceLink) => {
    setBusy(link.id)
    try {
      await revokeDeviceLink(link.id)
      setLinks((l) => (l ?? []).filter((x) => x.id !== link.id))
      toast.success(link.label === 'extension' ? 'Extension unlinked' : 'Assistant key turned off')
    } catch {
      toast.error('Could not unlink it')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft">
        {user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.image} alt="" className="size-11 shrink-0 rounded-full border border-border" referrerPolicy="no-referrer" />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface">
            <UserRound className="size-5 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name || user.email || 'Signed in'}</p>
          <p className="flex items-center gap-1.5 truncate text-[13.5px] text-muted-foreground">
            {user.provider === 'github' ? <GithubIcon className="size-3" /> : <GoogleIcon className="size-3" />}
            {user.email ? `${user.email} · ` : ''}via {PROVIDER_LABEL[user.provider ?? ''] ?? 'sign-in'}
          </p>
        </div>
        <button
          onClick={out}
          disabled={busy !== null}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
        >
          {busy === 'signout' ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
          Sign out
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-soft">
        <p className="border-b border-border px-4 py-3 text-[13.5px] font-medium text-muted-foreground">Linked extensions and assistants</p>
        {links === null ? (
          <p className="px-4 py-3 text-[13.5px] text-muted-foreground">Loading…</p>
        ) : links.length === 0 ? (
          <p className="px-4 py-3 text-[13.5px] leading-relaxed text-muted-foreground">
            None yet. Pairing the browser extension or creating an assistant key below links it to your account.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {links.map((link) => (
              <li key={link.id} className="flex items-center gap-3 px-4 py-2.5">
                {link.label === 'extension' ? <Puzzle className="size-4 text-muted-foreground" /> : <Bot className="size-4 text-muted-foreground" />}
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{link.label === 'extension' ? 'Browser extension' : 'AI assistant key'}</p>
                  <p className="text-[13.5px] text-muted-foreground">
                    Linked {when(link.created_at)} · last used {when(link.last_used_at)}
                  </p>
                </div>
                <button
                  onClick={() => unlink(link)}
                  disabled={busy !== null}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13.5px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  {busy === link.id && <Loader2 className="size-3.5 animate-spin" />}
                  Unlink
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-destructive/25 bg-destructive/[0.03] p-4 sm:flex-row sm:items-center">
        <div className="flex-1">
          <p className="text-sm font-medium">Delete account</p>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">Removes everything in your account, on every device.</p>
        </div>
        <button
          onClick={remove}
          disabled={busy !== null}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-2xl border border-destructive/30 px-4 text-sm font-medium text-destructive transition hover:bg-destructive hover:text-white disabled:opacity-50"
        >
          {busy === 'delete' ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          Delete account
        </button>
      </div>
    </div>
  )
}
