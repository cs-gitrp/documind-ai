'use client'

import { createContext, Fragment, useContext, useMemo } from 'react'
import type { DocBrief } from '@/lib/types'

export type GlossaryEntry = DocBrief['glossary'][number]

const GlossaryContext = createContext<GlossaryEntry[]>([])

/** U2: the document's own glossary (from its brief: cited and verified), for hover definitions. */
export function GlossaryProvider({ entries, children }: { entries: GlossaryEntry[]; children: React.ReactNode }) {
  return <GlossaryContext.Provider value={entries}>{children}</GlossaryContext.Provider>
}

export const useGlossary = () => useContext(GlossaryContext)

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A dotted-underlined term; hovering shows what the document says it means, and where. */
function Term({ entry, children }: { entry: GlossaryEntry; children: React.ReactNode }) {
  const pages = Array.from(new Set(entry.cites.map((c) => c.page))).sort((a, b) => a - b)
  return (
    <span className="group/term relative inline">
      <span tabIndex={0} className="cursor-help underline decoration-muted-foreground/60 decoration-dotted underline-offset-[3px] outline-none focus-visible:decoration-foreground">
        {children}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full left-0 z-30 mb-1.5 w-[min(18rem,70vw)] translate-y-1 rounded-lg border border-border bg-popover p-2.5 text-left text-xs leading-relaxed text-popover-foreground opacity-0 shadow-float transition-[opacity,transform,visibility] duration-150 group-hover/term:visible group-hover/term:translate-y-0 group-hover/term:opacity-100 group-focus-within/term:visible group-focus-within/term:opacity-100"
      >
        <span className="block font-medium">{entry.term}</span>
        <span className="mt-0.5 block text-muted-foreground">{entry.definition}</span>
        {pages.length > 0 && <span className="label-mono mt-1.5 block">Defined in the document · p. {pages.join(', ')}</span>}
      </span>
    </span>
  )
}

/**
 * Split text into glossary terms (rendered as <Term>) and the rest (rendered by `plain`). Longest terms win,
 * each term is matched as whole words, and only its first appearance in the text is marked, to keep passages
 * readable.
 */
export function useGlossaryText(text: string, plain: (s: string, key: string) => React.ReactNode): React.ReactNode {
  const entries = useGlossary()
  const re = useMemo(() => {
    const terms = entries.filter((e) => e.term.trim().length > 2).sort((a, b) => b.term.length - a.term.length).slice(0, 40)
    return terms.length ? new RegExp(`\\b(${terms.map((e) => escape(e.term.trim())).join('|')})\\b`, 'gi') : null
  }, [entries])
  if (!re) return plain(text, 'all')
  const byTerm = new Map(entries.map((e) => [e.term.trim().toLowerCase(), e]))
  const seen = new Set<string>()
  return text.split(re).map((part, i) => {
    const entry = i % 2 === 1 ? byTerm.get(part.toLowerCase()) : undefined
    if (entry && !seen.has(entry.term)) {
      seen.add(entry.term)
      return (
        <Term key={i} entry={entry}>
          {plain(part, `t${i}`)}
        </Term>
      )
    }
    return <Fragment key={i}>{plain(part, `p${i}`)}</Fragment>
  })
}
