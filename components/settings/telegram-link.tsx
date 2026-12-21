'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { getTelegramStatus, makeTelegramLink, unlinkTelegram } from '@/lib/api'

type Status = { enabled: boolean; bot: string | null; linked: number }

/** Whether this server runs the Telegram bot (the section hides when it doesn't). */
export function useTelegram() {
  const [status, setStatus] = useState<Status | null>(null)
  const refresh = useCallback(() => {
    getTelegramStatus().then(setStatus).catch(() => setStatus(null))
  }, [])
  useEffect(refresh, [refresh])
  return { status, refresh }
}

/**
 * PRD 2.2: link a Telegram chat to this library. The button opens t.me/<bot>?start=<one-time code>; Telegram's
 * Start button sends the code to the bot, which links that chat. Then questions, voice notes and files sent to the
 * bot use this library.
 */
export function TelegramLink({ status, refresh }: { status: Status; refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [waiting, setWaiting] = useState(false)

  // after the link opens, check now and then (for 2 minutes) whether the chat was linked
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(refresh, 4000)
    const stop = setTimeout(() => setWaiting(false), 120_000)
    return () => {
      clearInterval(t)
      clearTimeout(stop)
    }
  }, [waiting, refresh])

  const linked = status.linked
  useEffect(() => {
    if (waiting && linked > 0) setWaiting(false)
  }, [waiting, linked])

  const connect = async () => {
    // opened before the request so the browser treats it as the click's own window (no popup block)
    const win = window.open('about:blank', '_blank')
    setBusy(true)
    try {
      const r = await makeTelegramLink()
      if (win) {
        win.opener = null
        win.location.href = r.url
      } else window.location.href = r.url
      setWaiting(true)
    } catch (e) {
      win?.close()
      toast.error(e instanceof Error ? e.message : 'Could not make a Telegram link.')
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    setBusy(true)
    try {
      const r = await unlinkTelegram()
      toast.success(r.unlinked === 1 ? 'Telegram chat disconnected' : `${r.unlinked} Telegram chats disconnected`)
      refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not disconnect.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          <Send className="size-4 text-muted-foreground" /> Ask from Telegram
          {linked > 0 && (
            <span className="ml-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[12.5px] font-medium text-emerald-600 dark:text-emerald-400">
              {linked === 1 ? 'Linked' : `${linked} chats linked`}
            </span>
          )}
        </p>
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          Message <span className="font-medium text-foreground">@{status.bot}</span> a question or a voice note and get a cited
          answer from this library. Send it a PDF, DOCX, TXT or photo to add it. Only the chat’s id is kept, never your
          number.
        </p>
        {waiting && (
          <p className="flex items-center gap-1.5 text-[13.5px] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> Tap <span className="font-medium">Start</span> in Telegram to finish.
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        {linked > 0 && (
          <button
            onClick={disconnect}
            disabled={busy}
            className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            Disconnect
          </button>
        )}
        <button
          onClick={connect}
          disabled={busy}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
        >
          {busy && <Loader2 className="size-4 animate-spin" />}
          {linked > 0 ? 'Link another chat' : 'Connect Telegram'}
        </button>
      </div>
    </div>
  )
}
