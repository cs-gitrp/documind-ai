'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Link2Off, Printer } from 'lucide-react'
import { ApiError, getSharedConversation, toSource, type SharedConversation } from '@/lib/api'
import { formatDay, parseDate } from '@/lib/format'
import { ConversationDocument } from '@/components/shared/conversation-document'

/** D3: the public, read-only view of a shared conversation. */
export function SharedView({ id }: { id: string }) {
  const [conv, setConv] = useState<SharedConversation | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getSharedConversation(id)
      .then(setConv)
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'gone' : 'unreachable'))
  }, [id])

  if (error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <Link2Off className="size-6 text-muted-foreground" />
        <h1 className="mt-4 font-display text-2xl">{error === 'gone' ? 'This link no longer works' : 'Couldn’t load this conversation'}</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          {error === 'gone'
            ? 'Its owner turned sharing off, or the conversation was deleted.'
            : 'The DocuMind server may be waking up (free hosting sleeps when idle). Try again in a minute.'}
        </p>
        <Link href="/" className="mt-6 text-sm underline underline-offset-4">
          Open DocuMind
        </Link>
      </div>
    )
  }
  if (!conv) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-8 py-12" aria-busy="true">
        <div className="h-10 w-2/3 animate-pulse rounded-lg bg-muted" />
        <div className="h-40 animate-pulse rounded-lg bg-muted" />
        <div className="h-40 animate-pulse rounded-lg bg-muted" />
      </div>
    )
  }

  const filename = conv.document?.filename
  return (
    <>
      <div className="sticky top-0 z-10 border-b border-border bg-background/85 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-2.5 text-xs text-muted-foreground sm:px-8">
          <span>Shared from DocuMind · read-only</span>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-accent hover:text-foreground">
            <Printer className="size-3.5" /> Print or save as PDF
          </button>
        </div>
      </div>
      <ConversationDocument
        eyebrow="Shared conversation"
        title={conv.title}
        filename={filename}
        date={conv.created_at ? formatDay(parseDate(conv.created_at)) : undefined}
        messages={conv.messages.map((m) => ({
          role: m.role,
          content: m.content,
          sources: (m.sources || []).map((s) => toSource(s, filename ?? '')),
          visual: m.visual,
        }))}
        share={id}
      />
    </>
  )
}
