'use client'

import { useEffect, useState } from 'react'
import { Loader2, Puzzle } from 'lucide-react'
import { startPairing } from '@/lib/api'
import { useAccount } from '@/lib/account'

/** D4: a short code that connects the browser extension to this browser's library (valid 10 minutes, single use). */
export function ExtensionPairing({ sheet = false }: { sheet?: boolean }) {
  const [code, setCode] = useState<string | null>(null)
  const [expires, setExpires] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const signedIn = useAccount().status === 'signed_in'

  useEffect(() => {
    if (!code) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [code])

  const left = Math.max(0, Math.round((expires - now) / 1000))
  const expired = code !== null && left === 0

  const show = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await startPairing()
      setCode(r.code)
      setExpires(Date.now() + r.expires_in * 1000)
      setNow(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make a code.')
    } finally {
      setBusy(false)
    }
  }

  // on the extension's own page: eight blanks on a sheet, and the code lands in them
  if (sheet) {
    const letters = code && !expired ? code.replace(/[^A-Z0-9]/gi, '').split('') : null
    return (
      <div className="pair-sheet sheet">
        <p className="pair-slots" role="img" aria-label={letters ? `Pairing code ${letters.join(' ')}` : 'No code yet'}>
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="pair-slot">{letters?.[i] && <b key={code} style={{ '--i': i } as React.CSSProperties}>{letters[i]}</b>}</span>
          ))}
        </p>
        <div className="pair-foot">
          {letters ? (
            <p className="tabular-nums">Good for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}, once</p>
          ) : (
            <button type="button" onClick={show} disabled={busy} className="pair-go">
              {busy && <Loader2 className="size-4 animate-spin" />}
              {expired ? 'Show a new code' : 'Show my code'}
            </button>
          )}
          <p>In the extension, open Settings (the gear) and type it there.{signedIn && ' It then uses your account’s library.'}</p>
        </div>
        <p className="pair-error" role="alert">{error}</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Puzzle className="size-4 text-muted-foreground" /> Connect the DocuMind extension
        </p>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          The extension adds the page, PDF or YouTube video you’re on and answers in a side panel. In the extension, open
          Settings (the gear) and type this code:{' '}
          {signedIn
            ? 'it then uses your account’s library (unlink it any time under Account).'
            : 'it then uses this browser’s library, so documents appear in both.'}{' '}
          The code works once, for 10 minutes.
        </p>
        {error && <p className="text-[13.5px] text-destructive">{error}</p>}
      </div>
      {code && !expired ? (
        <div className="shrink-0 text-center">
          <p className="font-mono text-2xl font-semibold tracking-[0.18em]" aria-label={`Pairing code ${code.split('').join(' ')}`}>
            {code}
          </p>
          <p className="text-[13.5px] tabular-nums text-muted-foreground">
            expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </p>
        </div>
      ) : (
        <button
          onClick={show}
          disabled={busy}
          className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {expired ? 'Show a new code' : 'Show a pairing code'}
        </button>
      )}
    </div>
  )
}
