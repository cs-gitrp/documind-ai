'use client'

import { useEffect, useState } from 'react'
import { getChunk } from '@/lib/api'
import { PinButton } from '@/components/notebook/pin-button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'

/** A passage to show: which document, which passage (chunk) and page, and optionally a sentence to mark. */
export type PassageRef = { doc: { id: string; filename: string }; cite: { chunk_id: number; page: number }; quote?: string } | null

/** A side sheet with one cited passage, the quoted sentence marked, and a pin button. Used by compare and the map. */
export function PassageSheet({ open, onClose }: { open: PassageRef; onClose: () => void }) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setText(null)
    getChunk(open.doc.id, open.cite.chunk_id)
      .then((r) => setText(r.text))
      .catch(() => setText(''))
  }, [open])
  return (
    <Sheet open={!!open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        {open && (
          <div className="flex h-full flex-col">
            <div className="border-b border-border px-5 py-4">
              <SheetTitle className="truncate pr-8 text-sm font-medium">{open.doc.filename}</SheetTitle>
              <div className="mt-1 flex items-center gap-2">
                <p className="font-mono text-[11px] text-muted-foreground">page {open.cite.page}</p>
                <PinButton target={{ kind: 'passage', docId: open.doc.id, chunkId: open.cite.chunk_id }} label className="-my-1" />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {text === null ? (
                <div className="space-y-2">
                  {[100, 94, 97, 60].map((w, i) => (
                    <div key={i} className="h-3 animate-pulse rounded bg-muted" style={{ width: `${w}%` }} />
                  ))}
                </div>
              ) : text ? (
                <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-foreground/90">
                  <Quoted text={text} quote={open.quote} />
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">This passage couldn’t be loaded.</p>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

/** The passage with the side's sentence marked, when the side quotes it word for word (sentence-by-sentence rows). */
function Quoted({ text, quote }: { text: string; quote?: string }) {
  const words = quote?.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const m = words?.length ? new RegExp(words.join('\\s+')).exec(text) : null // the passage may wrap the sentence
  if (!m) return <>{text}</>
  return (
    <>
      {text.slice(0, m.index)}
      <mark className="mark-highlight bg-transparent text-foreground">{m[0]}</mark>
      {text.slice(m.index + m[0].length)}
    </>
  )
}
