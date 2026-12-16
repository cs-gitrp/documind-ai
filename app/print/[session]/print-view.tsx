'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'
import { getChatSession, toSource } from '@/lib/api'
import { formatDay, parseDate } from '@/lib/format'
import { useWorkspace } from '@/lib/workspace'
import { ConversationDocument, type DocMessage } from '@/components/shared/conversation-document'

/**
 * D3 "Export as PDF": the conversation as a clean, cited document, then the browser's print dialog
 * ("Save as PDF"). No server PDF engine: the print stylesheet does the layout.
 */
export function PrintView({ sessionId }: { sessionId: string }) {
  const { sessions, documents, loading } = useWorkspace()
  const [messages, setMessages] = useState<DocMessage[] | null>(null)
  const [missing, setMissing] = useState(false)
  const printed = useRef(false)
  const session = sessions.find((s) => s.id === sessionId)
  const doc = documents.find((d) => d.id === session?.documentId)

  useEffect(() => {
    if (loading) return
    getChatSession(sessionId)
      .then((rows) => {
        if (!rows) return setMissing(true)
        setMessages(
          rows.map((m) => ({
            role: m.role,
            content: m.content,
            sources: m.role === 'assistant' ? (m.sources || []).map((s: unknown) => toSource(s, doc?.filename ?? '')) : [],
            visual: m.visual,
          })),
        )
      })
      .catch(() => setMissing(true))
  }, [sessionId, loading, doc?.filename])

  useEffect(() => {
    if (!messages || printed.current) return
    printed.current = true
    const t = setTimeout(() => window.print(), 400) // let fonts and layout settle
    return () => clearTimeout(t)
  }, [messages])

  if (missing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-center">
        <p className="font-display text-2xl">This conversation isn’t available</p>
        <Link href="/history" className="text-sm underline underline-offset-4">
          Back to History
        </Link>
      </div>
    )
  }
  if (!messages) return <div className="mx-auto mt-12 h-64 max-w-3xl animate-pulse rounded-xl bg-muted" />

  return (
    <>
      <div className="border-b border-border print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-2.5 text-sm sm:px-8">
          <Link href={`/chat?session=${sessionId}${doc ? `&docId=${doc.id}` : ''}`} className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> Back to the chat
          </Link>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
            <Printer className="size-3.5" /> Print or save as PDF
          </button>
        </div>
      </div>
      <ConversationDocument
        eyebrow="DocuMind conversation"
        title={session?.title || messages.find((m) => m.role === 'user')?.content || 'Conversation'}
        filename={doc?.filename}
        date={session ? formatDay(parseDate(session.createdAt)) : undefined}
        messages={messages}
      />
    </>
  )
}
