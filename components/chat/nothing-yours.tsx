'use client'

import Link from 'next/link'
import { Upload } from 'lucide-react'
import { titleOf } from '@/components/documents/cover'
import type { ChatMessage } from '@/lib/types'

/** The server's fixed ways of saying it found nothing (routers/chat.py, services/language.py). */
const NOTHING =
  /I cannot find this information|I looked in your documents and on the web but found nothing|I couldn['’]t find that in your documents|जानकारी दिए गए दस्तावेज़ में नहीं मिली|jaankari diye gaye document mein nahi mili/i

function foundNothing(m?: ChatMessage): boolean {
  if (m?.role !== 'assistant' || m.status !== 'done' || m.web?.status === 'answered') return false
  return m.web?.status === 'nothing_found' || (m.content.length < 400 && NOTHING.test(m.content))
}

/** Asked about something of their own ("my lease", "the file I uploaded"): a web page can't be the answer to that. */
const THEIRS = /\b(my|our|mera|meri|mere|hamara|hamare|hamari|i (uploaded|added|attached|sent)|(this|the|attached|uploaded) (document|file|pdf|contract|agreement|lease|report|paper|invoice|resume|cv))\b|मेरा|मेरी|मेरे|हमारा|हमारी/i

/** An answer with nothing of theirs behind it, though that's what was asked for. */
export function missedTheirs(question: string | undefined, m?: ChatMessage): 'nothing' | 'web' | null {
  if (foundNothing(m)) return 'nothing'
  return m?.status === 'done' && m.web?.status === 'answered' && THEIRS.test(question ?? '') ? 'web' : null
}

/** Under an answer that found nothing because nothing here is theirs yet: why, and the way on. The question is kept. */
export function NothingYours({ web, samples, reading, onUpload }: { /** it was answered from the web instead */ web?: boolean; samples: boolean; reading?: string | null; onUpload: () => void }) {
  return (
    <aside className="yours sheet" data-reading={reading ? '' : undefined} role="status">
      {reading ? (
        <>
          <p className="yours-head">Reading <em>{titleOf(reading)}</em></p>
          <p>Your question is kept. It’s asked again the moment this is read.</p>
          <i className="yours-scan" aria-hidden="true" />
        </>
      ) : (
        <>
          <p className="yours-head">{web ? <>That’s the web, not <em>yours</em></> : samples ? <>None of them are <em>yours</em> yet</> : <>There’s nothing of <em>yours</em> here yet</>}</p>
          <p>{web ? 'You haven’t added anything of your own yet. ' : samples ? 'It could only look in the samples. ' : ''}Add the document this is about, and your question is asked again for you.</p>
          <div className="yours-do">
            <button type="button" onClick={onUpload}><Upload className="size-4" /> Upload a document</button>
            <Link href="/connectors">or connect your apps</Link>
          </div>
        </>
      )}
    </aside>
  )
}
