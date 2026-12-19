'use client'

import { useEffect, useRef } from 'react'
import { Plus } from 'lucide-react'
import type { DocumentItem } from '@/lib/types'
import { Cover, titleOf } from '@/components/documents/cover'

export interface Sending {
  name: string
  progress: number
}

/**
 * The empty place in the hand of cards. While there's nothing of yours it rests among the samples; a file held over
 * the page makes it rise and lean towards it; the file is written on it as it goes up; then it is that document.
 * For everyone else it stays out of sight until a file is held over the page.
 */
export function BlankSheet({
  resting,
  held,
  sending,
  doc,
  onPress,
}: {
  /** there's nothing of yours yet, so the place shows */
  resting: boolean
  /** how many files are being held over the page */
  held: number
  sending: Sending | null
  /** what the sheet became */
  doc?: DocumentItem
  onPress: () => void
}) {
  const state = held ? 'held' : sending ? 'sending' : doc ? (doc.status === 'indexed' ? 'ready' : 'reading') : resting ? 'resting' : 'away'
  const ref = useRef<HTMLButtonElement>(null)

  // lean towards the file
  useEffect(() => {
    const el = ref.current
    if (!held || !el) return
    const lean = (e: DragEvent) => {
      const r = el.parentElement!.getBoundingClientRect()
      const t = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2 || 1)))
      el.style.setProperty('--pull', `${(t * 46).toFixed(1)}px`)
      el.style.setProperty('--lean', `${(t * 5).toFixed(2)}deg`)
    }
    window.addEventListener('dragover', lean)
    return () => {
      window.removeEventListener('dragover', lean)
      el.style.removeProperty('--pull')
      el.style.removeProperty('--lean')
    }
  }, [held])

  const became = doc && !held && !sending
  const say = state === 'ready' ? 'Ready. Ask it anything' : doc?.progress || 'Being read'

  return (
    <button ref={ref} type="button" onClick={onPress} disabled={!!sending} className="blank" data-state={state} aria-label={became ? `${say}: ${doc.filename}` : undefined} tabIndex={state === 'away' ? -1 : undefined} aria-hidden={state === 'away' || undefined}>
      {became ? (
        <>
          <span className="blank-say">{say}</span>
          <Cover doc={doc} />
        </>
      ) : (
        <span className="blank-face">
          {state !== 'sending' && <span className="blank-plus"><Plus className="size-[18px]" strokeWidth={2.4} /></span>}
          {state === 'held' ? (
            <>
              <b>Let go, and {held > 1 ? 'they’re' : 'it’s'} <em>yours</em></b>
              <small>PDF, Word, text or a picture, up to 25 MB each</small>
            </>
          ) : sending ? (
            <>
              <b className="blank-name">{titleOf(sending.name)}</b>
              <i className="blank-line" style={{ transform: `scaleX(${Math.max(0.04, sending.progress)})` }} />
              <small>On its way</small>
            </>
          ) : (
            <>
              <b>Your first <em>document</em></b>
              <small>
                <span className="blank-mouse">Drop a PDF, Word file or photo, or press to choose</span>
                <span className="blank-touch">A PDF, Word file or photo</span>
              </small>
            </>
          )}
        </span>
      )}
    </button>
  )
}
