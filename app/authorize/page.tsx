'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { BookOpenCheck, Check, Loader2, Search, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { approveMcp, denyMcp, getMcpApp, type McpConsent } from '@/lib/api'
import { useAccount } from '@/lib/account'
import { LogoMark, btn } from '@/components/shared/brand'
import { cn } from '@/lib/utils'

/**
 * The consent page of DocuMind's own sign-in (services/mcp_oauth.py): an assistant such as Claude.ai sends the person
 * here; Allow gives it read-only use of this library and returns to the assistant with a single-use code.
 */
function Consent() {
  const params = useSearchParams()
  const account = useAccount()
  const req: McpConsent = useMemo(
    () => ({
      client_id: params.get('client_id') ?? '',
      redirect_uri: params.get('redirect_uri') ?? '',
      code_challenge: params.get('code_challenge') ?? '',
      code_challenge_method: params.get('code_challenge_method') ?? '',
      state: params.get('state'),
    }),
    [params],
  )
  const [app, setApp] = useState<{ name: string; callback_host: string; known: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<'allow' | 'deny' | null>(null)

  useEffect(() => {
    if (params.get('response_type') !== 'code' || !req.client_id || !req.redirect_uri) {
      setError('This sign-in link is incomplete. Start connecting again from your assistant.')
      return
    }
    getMcpApp(req.client_id, req.redirect_uri)
      .then(setApp)
      .catch((e) => setError(e instanceof Error ? e.message : 'This assistant isn’t registered with DocuMind.'))
  }, [params, req])

  const answer = async (allow: boolean) => {
    setBusy(allow ? 'allow' : 'deny')
    try {
      const { redirect } = await (allow ? approveMcp(req) : denyMcp(req))
      window.location.assign(redirect)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again from your assistant.')
      setBusy(null)
    }
  }

  const library =
    account.status === 'signed_in'
      ? `your account’s library (${account.user.email ?? account.user.name ?? 'signed in'})`
      : 'this browser’s library'

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="nc-stage pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-raised sm:p-7">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl border border-border bg-background shadow-soft">
            <LogoMark className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Connect to DocuMind</p>
            <h1 className="truncate font-display text-lg tracking-tight">
              {error ? 'Can’t connect' : app ? `Allow ${app.name} to use your documents?` : 'Checking the request…'}
            </h1>
          </div>
        </div>

        {error ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>
        ) : !app ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Looking up the assistant…
          </div>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-muted-foreground">
              <b className="text-foreground">{app.name}</b> will be able to use {library}:
            </p>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li className="flex gap-2.5"><Search className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> Search your documents and read passages, with citations</li>
              <li className="flex gap-2.5"><BookOpenCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> Ask DocuMind and fact-check answers against your documents</li>
              <li className="flex gap-2.5"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" /> Read-only: it can’t upload, change or delete anything</li>
            </ul>
            {!app.known && (
              <p className="mt-4 flex gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />
                <span>
                  This doesn’t return to a known assistant. The name “{app.name}” is chosen by whoever set it up, so only allow it if you
                  started this from an app you trust on <b>{app.callback_host}</b>.
                </span>
              </p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              You’ll return to <span className="font-mono text-foreground">{app.callback_host}</span>. You can disconnect it any time in
              Connectors → Claude, Cursor, VS Code.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2">
              <button onClick={() => answer(false)} disabled={!!busy} className={cn(btn.secondary, 'h-10')}>
                {busy === 'deny' ? <Loader2 className="animate-spin" /> : <X />} Don’t allow
              </button>
              <button onClick={() => answer(true)} disabled={!!busy || account.status === 'loading'} className={cn(btn.accent, 'h-10')}>
                {busy === 'allow' ? <Loader2 className="animate-spin" /> : <Check />} Allow
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function AuthorizePage() {
  return (
    <Suspense fallback={null}>
      <Consent />
    </Suspense>
  )
}
