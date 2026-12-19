'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Rise } from '@/components/shared/rise'

/**
 * Why it reaches so far: every feature is the answer to one idea, followed everywhere. Grouped by the question it
 * answers, each says the step it removes. Beside them, what was turned down, because what you refuse shows the
 * judgement as much as what you add.
 */
const GROUPS = [
  {
    key: 'where-docs',
    q: 'Where are your documents?',
    a: 'Rarely in one folder. So DocuMind goes to them.',
    items: [
      { name: 'Drive and Dropbox', before: 'Download the file, then upload it again.', now: 'Pick it where it already lives.' },
      { name: 'A link', before: 'Save the page as a PDF first.', now: 'Paste the address; it’s read safely on the server.' },
      { name: 'Notion, Linear, Jira, GitHub', before: 'Copy pages out by hand, and they go stale.', now: 'Ask across them as they are today.' },
      { name: 'Scans and photos', before: 'A picture of a page can’t be searched.', now: 'Read by OCR, searchable like text.' },
    ],
  },
  {
    key: 'where-you',
    q: 'Where are you when you need it?',
    a: 'Not always on DocuMind’s page. So it comes to you.',
    items: [
      { name: 'Browser extension', before: 'Switch tabs, find the document, ask.', now: 'Ask about the page you’re reading, from the page.' },
      { name: 'Telegram', before: 'Wait until you’re at a computer.', now: 'Ask from your phone, in the chat you already use.' },
      { name: 'MCP server', before: 'Paste passages into your assistant.', now: 'Your assistant searches your library itself.' },
      { name: 'Voice and Hindi', before: 'Type, in English.', now: 'Speak, or ask in Hindi or Hinglish; answers stay cited.' },
    ],
  },
  {
    key: 'what-next',
    q: 'What do you do with the answer?',
    a: 'An answer is rarely the end. So it carries on.',
    items: [
      { name: 'Diagrams and tables', before: 'Redraw the process yourself.', now: 'Drawn from the passages, every box cited.' },
      { name: 'Compare', before: 'Read two versions side by side, line by line.', now: 'Every difference found, quoted from both.' },
      { name: 'Actions and deadlines', before: 'Copy dates into a calendar by hand.', now: 'Prepared for you; they run when you press.' },
      { name: 'Notebook and reports', before: 'Collect answers in another app.', now: 'Pin them, and a cited report writes itself.' },
    ],
  },
] as const

const NO = [
  { name: 'Kafka', why: 'Six orders of magnitude more than the volume needs, and none of the queue’s real needs. A table in the database does all of them.' },
  { name: 'The agent on every question', why: 'Three times the cost for a gain within noise. It runs only on multi-part questions, where it measurably helps.' },
  { name: 'HyDE', why: 'Built, measured, and switched off: it added nothing once the reranker scored the real question.' },
  { name: 'A paid GPU', why: 'Every model was made to fit a free CPU instead, by measuring where the memory and time went.' },
  { name: 'Unconfirmed actions', why: 'An assistant can prepare a change in another app. Only your press sends it.' },
] as const

export function Why() {
  const [open, setOpen] = useState<string>(GROUPS[0].key)
  const g = GROUPS.find((x) => x.key === open)!
  return (
    <section className="why" aria-labelledby="why-title">
      <p className="label-mono">The reasoning</p>
      <h2 id="why-title" className="chapter-title">
        <Rise text={'Not a *checklist*.'} />
      </h2>
      <p className="chapter-lede">
        DocuMind follows one idea everywhere: <strong>the answer should come from your documents, wherever they are and wherever you are.</strong> A feature got in only if it removed a step someone was actually taking. Pick a question to see the features that answer it.
      </p>

      <div className="why-grid">
        <div className="why-questions" role="tablist" aria-label="Questions">
          {GROUPS.map((x, i) => (
            <button
              key={x.key}
              type="button"
              role="tab"
              aria-selected={open === x.key}
              className={cn('why-q', open === x.key && 'is-on')}
              onClick={() => setOpen(x.key)}
            >
              <span className="label-mono">{String(i + 1).padStart(2, '0')}</span>
              <span className="why-q-text">{x.q}</span>
              <span className="why-q-a">{x.a}</span>
            </button>
          ))}
        </div>
        <ul className="why-items sheet" role="tabpanel" key={open}>
          {g.items.map((it, i) => (
            <li key={it.name} style={{ ['--i' as string]: i }}>
              <span className="why-name">{it.name}</span>
              <span className="why-before">
                <span className="label-mono">Before</span>
                <s>{it.before}</s>
              </span>
              <span className="why-now">
                <span className="label-mono">Now</span>
                {it.now}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="said-no">
        <p className="label-mono">What we said no to</p>
        <ul>
          {NO.map((n, i) => (
            <li key={n.name} style={{ ['--i' as string]: i }}>
              <span className="said-no-name">{n.name}</span>
              <span className="said-no-why">{n.why}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
