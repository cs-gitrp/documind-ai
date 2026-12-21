'use client'

import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Source, WebSource } from '@/lib/types'
import { matchLevel } from './evidence-panel'
import { letterFor } from '@/lib/web-lookup'

/**
 * Turn inline citations into links the renderer can style:
 *   [1] / [2][3] / [Chunk 2] / (Chunk 2)  →  [1](#cite-1)
 * Bracketed numbers followed by "(" are real markdown links and left alone.
 */
function linkCitations(text: string, max: number, webMax = 0): string {
  // C4: [W2] cites a passage of a web page in the answer's web part.
  if (webMax) text = text.replace(/\[W(\d{1,2})\](?!\()/g, (m, n) => (+n >= 1 && +n <= webMax ? `[W${n}](#web-${n})` : m))
  if (!max) return text
  // Code samples stay as written: "x = [1, 2]" there is a list, not two sources.
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((piece, i) => (i % 2 ? piece : linkPlain(piece, max)))
    .join('')
}

function linkPlain(text: string, max: number): string {
  const ok = (n: string) => +n >= 1 && +n <= max
  return text
    // gpt-oss style: 【2】 or 【2†L1-L4】
    .replace(/【(\d{1,2})(?:†[^】]*)?】/g, (m, n) => (ok(n) ? `[${n}](#cite-${n})` : m))
    // other habits: [p2], [Passage 2], [2, 3], 【2, 3】 (new answers arrive already as [n]: services/citations.py)
    .replace(/[[【](?:p(?=\d)|passages? |sources? )(\d{1,2})[\]】](?!\()/gi, (m, n) => (ok(n) ? `[${n}](#cite-${n})` : m))
    .replace(/[[【](\d{1,2}(?:\s*[,;]\s*\d{1,2})+)[\]】](?!\()/g, (m, list: string) => {
      const ns = list.split(/[,;]/).map((x) => x.trim())
      return ns.every(ok) ? ns.map((n) => `[${n}](#cite-${n})`).join('') : m
    })
    .replace(/[[(]Chunks? (\d+)[\])]/gi, (m, n) => (ok(n) ? `[${n}](#cite-${n})` : m))
    .replace(/\[(\d{1,2})\](?!\()/g, (m, n) => (+n >= 1 && +n <= max ? `[${n}](#cite-${n})` : m))
}

/** C4: a web citation opens the page in a new tab; hover shows the site and the passage. */
export function WebCitationChip({ n, source }: { n: number; source?: WebSource }) {
  return (
    <span className="group/cite relative inline-block align-baseline">
      <a
        href={source?.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        referrerPolicy="no-referrer"
        className="mx-[1px] inline-flex h-[17px] min-w-[17px] -translate-y-[1px] items-center justify-center rounded-[4px] border border-border bg-surface-2 px-[3px] font-mono text-[10.5px] font-semibold text-foreground no-underline transition-[background-color,color,transform] duration-150 hover:-translate-y-[2px] hover:bg-ink hover:text-ink-foreground"
        aria-label={`${source?.site || 'Web'} source ${n}${source ? `: ${source.title || source.site}` : ''} (opens in a new tab)`}
      >
        {letterFor(source?.provider)}
        {n}
      </a>
      {source && (
        <span
          role="tooltip"
          className="cite-tip pointer-events-none hidden absolute bottom-full left-1/2 z-30 mb-2 w-[min(20rem,80vw)] -translate-x-1/2 translate-y-1 rounded-lg border border-border bg-popover p-3 text-left text-xs leading-relaxed text-popover-foreground opacity-0 shadow-float transition-[opacity,transform,display] transition-discrete duration-150 group-hover/cite:block group-hover/cite:starting:translate-y-1 group-hover/cite:starting:opacity-0 group-hover/cite:translate-y-0 group-hover/cite:opacity-100"
        >
          <span className="label-mono mb-1.5 block !text-foreground">
            [{letterFor(source.provider)}{n}] · {source.site}
          </span>
          <span className="mb-1 block font-medium">{source.title}</span>
          <span className="line-clamp-4 border-l-2 border-border pl-2 text-muted-foreground">{source.text}</span>
        </span>
      )}
    </span>
  )
}

export function CitationChip({ n, source, onClick }: { n: number; source?: Source; onClick?: (n: number) => void }) {
  return (
    <span className="group/cite relative inline-block align-baseline">
      <button
        type="button"
        onClick={() => onClick?.(n)}
        data-cite={n}
        className="mx-[1px] inline-flex h-[17px] min-w-[17px] -translate-y-[1px] items-center justify-center rounded-[4px] bg-highlight px-[3px] font-mono text-[10.5px] font-semibold text-foreground transition-[background-color,color,transform] duration-150 hover:-translate-y-[2px] hover:bg-ink hover:text-ink-foreground focus-visible:bg-ink focus-visible:text-ink-foreground"
        aria-label={`Source ${n}${source ? `, page ${source.page}` : ''}`}
      >
        {n}
      </button>
      {source && (
        <span
          role="tooltip"
          className="cite-tip pointer-events-none hidden absolute bottom-full left-1/2 z-30 mb-2 w-[min(20rem,80vw)] -translate-x-1/2 translate-y-1 rounded-lg border border-border bg-popover p-3 text-left text-xs leading-relaxed text-popover-foreground opacity-0 shadow-float transition-[opacity,transform,display] transition-discrete duration-150 group-hover/cite:block group-hover/cite:starting:translate-y-1 group-hover/cite:starting:opacity-0 group-hover/cite:translate-y-0 group-hover/cite:opacity-100"
        >
          <span className="mb-1.5 flex items-center justify-between">
            <span className="label-mono !text-foreground">
              [{n}] · page {source.page}
            </span>
            {/* Same plain-language label + raw score as the evidence panel (a bare "0% match" confused readers). */}
            <span className="font-mono text-[11px] text-muted-foreground">
              {matchLevel(source).label} · rerank {source.rerankScore.toFixed(2)}
            </span>
          </span>
          <span className="line-clamp-4 border-l-2 border-evidence pl-2 text-muted-foreground">{source.text}</span>
        </span>
      )}
    </span>
  )
}

/**
 * Models sometimes write a two-column table header, then put each row's whole text in the first cell (seen 8 Dec:
 * "Feature | How the system treats it" with every second cell empty). Drop any column that is empty in every
 * row, header included, so the answer doesn't show a blank column.
 */
export function dropEmptyColumns(md: string): string {
  const lines = md.split('\n')
  const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/)
  const isDelim = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)
  for (let i = 0; i + 1 < lines.length; i++) {
    if (!lines[i].includes('|') || !isDelim(lines[i + 1])) continue
    let end = i + 2
    while (end < lines.length && lines[end].trim().startsWith('|')) end++
    const head = cells(lines[i])
    const rows = lines.slice(i + 2, end).map(cells)
    const empty = head.map((_, c) => rows.length > 0 && rows.every((r) => !(r[c] ?? '').trim()))
    if (empty.some(Boolean) && !empty.every(Boolean)) {
      const keep = (r: string[]) => `| ${r.filter((_, c) => !empty[c]).map((x) => x.trim()).join(' | ')} |`
      lines[i] = keep(head)
      lines[i + 1] = keep(cells(lines[i + 1]))
      rows.forEach((r, k) => (lines[i + 2 + k] = keep(head.map((_, c) => r[c] ?? ''))))
    }
    i = end - 1
  }
  return lines.join('\n')
}

/**
 * Models put `<br>` inside table cells (a cell can't hold a newline in markdown). Raw HTML is never rendered here,
 * so it showed as literal text; this turns only `<br>` HTML nodes into real line breaks. Other HTML stays inert.
 */
type MdNode = { type: string; value?: string; children?: MdNode[] }
export function remarkBreaks() {
  const walk = (node: MdNode) => {
    node.children?.forEach((child, i, list) => {
      if (child.type === 'html' && /^<br\s*\/?>$/i.test((child.value ?? '').trim())) list[i] = { type: 'break' }
      else walk(child)
    })
  }
  return (tree: MdNode) => walk(tree)
}

export const Markdown = memo(function Markdown({
  content,
  sources = [],
  onCite,
  citeCount,
  webSources = [],
}: {
  content: string
  sources?: Source[]
  /** C4: web passages the content may cite as [Wn] */
  webSources?: WebSource[]
  onCite?: (n: number) => void
  /** How many passage numbers are valid; defaults to sources.length. */
  citeCount?: number
}) {
  return (
    <div className="prose-answer">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        components={{
          // Never load images from an answer: a poisoned document can ask the model to embed
          // an image whose URL carries the conversation to an attacker's server.
          img: ({ alt }) => (
            <span
              className="rounded border border-dashed border-border px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
              title="Images in answers are never loaded"
            >
              image not loaded{alt ? `: ${alt}` : ''}
            </span>
          ),
          // The wrapper scrolls (a table with too many columns); the table itself stays full width so text wraps.
          table: ({ children }) => (
            <div className="table-wrap" tabIndex={0} role="group" aria-label="Table">
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) => {
            const w = /^#web-(\d+)$/.exec(href || '')
            if (w) return <WebCitationChip n={Number(w[1])} source={webSources[Number(w[1]) - 1]} />
            const m = /^#cite-(\d+)$/.exec(href || '')
            if (m) {
              const n = Number(m[1])
              return <CitationChip n={n} source={sources[n - 1]} onClick={onCite} />
            }
            if (!/^https?:\/\//i.test(href || '')) return <span>{children}</span>
            return (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow" referrerPolicy="no-referrer" title={href}>
                {children}
              </a>
            )
          },
        }}
      >
        {linkCitations(dropEmptyColumns(content), citeCount ?? sources.length, webSources.length)}
      </ReactMarkdown>
    </div>
  )
})
