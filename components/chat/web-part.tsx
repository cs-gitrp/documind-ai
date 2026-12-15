'use client'

import { ArrowUpRight, Globe, Loader2 } from 'lucide-react'
import type { Source, WebLookup } from '@/lib/types'
import { NOTION_LABEL, WEB_LABEL } from '@/lib/web-lookup'
import { AppIcon } from '@/components/connectors/app-icon'
import { Markdown } from './markdown'

/** Split an answer into the document's part and the part the server appended after WEB_LABEL (or NOTION_LABEL). */
export function splitWeb(content: string): [string, string | null] {
  for (const label of [WEB_LABEL, NOTION_LABEL]) {
    const i = content.indexOf(label)
    if (i >= 0) return [content.slice(0, i).trimEnd(), content.slice(i + label.length).trim()]
  }
  return [content, null]
}

/**
 * C4: what DocuMind found on the web after the document couldn't answer. Always visibly separate from the
 * document's answer, with its own [Wn] citations that open the page.
 */
export function WebPart({
  text,
  web,
  sources,
  onCite,
  streaming,
}: {
  text: string | null
  web?: WebLookup
  sources: Source[]
  onCite?: (n: number) => void
  streaming: boolean
}) {
  const searching = web?.status === 'searching' && !text
  const webSources = web?.sources ?? []
  const cited = webSources.filter((s) => s.cited)
  const notion = web?.origin === 'notion'
  const where = notion ? 'your Notion' : 'the web'
  return (
    <section className="mt-4 rounded-xl border border-border bg-surface/50 px-4 py-3" aria-label={`From ${where}`}>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {notion ? <AppIcon id="notion" size="sm" className="size-5 rounded-md shadow-none [&_svg]:size-3.5" /> : <Globe className="size-3.5" />}
        From {where} · not from your document
      </p>
      {searching ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
          <Loader2 className="size-3.5 animate-spin" /> {notion ? 'Looking in your Notion…' : 'Looking further on the web…'}
        </p>
      ) : text ? (
        <Markdown content={text} sources={sources} onCite={onCite} citeCount={sources.length || (streaming ? 10 : 0)} webSources={webSources} />
      ) : null}
      {!streaming && cited.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {cited.map((s) => (
            <li key={s.n}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                referrerPolicy="no-referrer"
                className="inline-flex max-w-[18rem] items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
                title={s.title}
              >
                <span className="font-mono text-[10.5px] font-semibold text-foreground">{notion ? 'N' : 'W'}{s.n}</span>
                <span className="truncate">{s.site} · {s.title}</span>
                <ArrowUpRight className="size-3 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {!streaming && web?.status === 'answered' && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          {notion
            ? 'Every sentence here was checked against the Notion page it cites. Your document stays the source of truth.'
            : 'Every sentence here was checked against the web page it cites. Web pages can be wrong: the document is the source of truth.'}
        </p>
      )}
    </section>
  )
}
