/**
 * The chat endpoint streams plain text:
 *   <answer tokens…>\n__SESSION_ID__<id>__SOURCES__<json>
 * Agent mode also interleaves markers that are never part of the answer:
 *   \n⟦step {json}⟧\n      a graph step (plan / retrieve / grade / rewrite / answer / verify)
 *   \n⟦claims [json]⟧\n    the self-check verdicts (or null if the check failed)
 *   \n⟦guard {json}⟧\n     prompt-injection guard report (links removed, leaks withheld)
 *   \n⟦route {json}⟧\n     auto mode: the chosen route and why (C2), before the answer
 *   \n[🔧 Used tool: a, b]\n  legacy tool markers (older backends)
 * Chunks can split anywhere, including inside a marker, so we always parse the
 * whole buffer received so far.
 */

import type { AgentStep, CachedInfo, CheckedClaim, Coverage, GuardNotice, PageVisual, RouteInfo, TraceSummary, VisualAnswer, WebLookup, ImageVisual, ExtractionVisual, ResearchVisual, PrivateInfo } from './types'

const TRAILER = '\n__SESSION_ID__'
const TOOL_RE = /\n?\[🔧 Used tool: ([^\]]*)\]\n?/g
const STEP_RE = /\n?⟦step (\{[\s\S]*?\})⟧\n?/g
const CLAIMS_RE = /\n?⟦claims ([\s\S]*?)⟧\n?/g
const TRACE_RE = /\n?⟦trace (\{[\s\S]*?\})⟧\n?/g
const GUARD_RE = /\n?⟦guard (\{[\s\S]*?\})⟧\n?/g
/** Auto mode (C2): how DocuMind chose to answer, sent before the answer. */
const ROUTE_RE = /\n?⟦route (\{[\s\S]*?\})⟧\n?/g
/** S4: a visual answer's structure, sent before its text version. */
const VISUAL_RE = /\n?⟦visual (\{[\s\S]*?\})⟧\n?/g
/** C3: the answer came from an earlier identical question (sent first). */
const CACHED_RE = /\n?⟦cached (\{[\s\S]*?\})⟧\n?/g
/** R2: which parts of the question the answer covers, sent after the answer. */
const COVERAGE_RE = /\n?⟦coverage (\{[\s\S]*?\})⟧\n?/g
/** C4: web lookup after the answer ("searching", then the result with its sources). The last one wins. */
const WEB_RE = /\n?⟦web (\{[\s\S]*?\})⟧\n?/g
/** Private mode: the on-device model's state. The last one wins. */
const PRIVATE_RE = /\n?⟦private (\{[\s\S]*?\})⟧\n?/g

export const WITHHELD =
  "This answer was withheld because it repeated DocuMind's internal instructions, which usually means a document tried to manipulate the model."

export interface ParsedStream {
  answer: string
  tools: string[]
  steps: AgentStep[]
  /** undefined: not received yet; null: the self-check ran but failed */
  claims: CheckedClaim[] | null | undefined
  /** per-request performance summary, when the server sent one */
  perf: TraceSummary | undefined
  /** prompt-injection guard report, when the server sent one */
  guard: GuardNotice | undefined
  /** auto mode: the route, as soon as it arrives (first thing in the stream) */
  route: RouteInfo | undefined
  /** S4: the visual answer, when the server drew one */
  visual: VisualAnswer | PageVisual | ImageVisual | ExtractionVisual | ResearchVisual | undefined
  /** R2: parts of the question covered / not covered */
  coverage: Coverage | undefined
  /** C3: answered from an earlier identical question */
  cached: CachedInfo | undefined
  /** C4: web lookup status and sources */
  web: WebLookup | undefined
  private: PrivateInfo | undefined
  sessionId: string | null
  rawSources: unknown[] | null
  complete: boolean
}

export function parseChatStream(buffer: string): ParsedStream {
  let body = buffer
  let sessionId: string | null = null
  let rawSources: unknown[] | null = null
  let complete = false

  const t = buffer.indexOf(TRAILER)
  if (t !== -1) {
    body = buffer.slice(0, t)
    const meta = buffer.slice(t + TRAILER.length)
    const [id, sourcesJson] = meta.split('__SOURCES__')
    if (sourcesJson !== undefined) {
      sessionId = id || null
      try {
        rawSources = JSON.parse(sourcesJson)
        complete = true
      } catch {
        /* sources JSON still arriving */
      }
    }
  } else {
    // Hold back a partial trailer so "\n__SESS" never flashes on screen.
    for (let k = Math.min(TRAILER.length - 1, body.length); k > 0; k--) {
      if (TRAILER.startsWith(body.slice(-k))) {
        body = body.slice(0, -k)
        break
      }
    }
  }

  const steps: AgentStep[] = []
  body = body.replace(STEP_RE, (_, json: string) => {
    try {
      steps.push(JSON.parse(json))
    } catch {
      /* ignore a malformed step */
    }
    return ''
  })

  let claims: CheckedClaim[] | null | undefined
  body = body.replace(CLAIMS_RE, (_, json: string) => {
    try {
      claims = JSON.parse(json)
    } catch {
      claims = null
    }
    return ''
  })

  let perf: TraceSummary | undefined
  body = body.replace(TRACE_RE, (_, json: string) => {
    try {
      perf = JSON.parse(json)
    } catch {
      /* ignore a malformed summary */
    }
    return ''
  })

  let route: RouteInfo | undefined
  body = body.replace(ROUTE_RE, (_, json: string) => {
    try {
      route = JSON.parse(json)
    } catch {
      /* ignore a malformed route */
    }
    return ''
  })

  let cached: CachedInfo | undefined
  body = body.replace(CACHED_RE, (_, json: string) => {
    try {
      cached = JSON.parse(json)
    } catch {
      /* ignore a malformed marker */
    }
    return ''
  })

  let coverage: Coverage | undefined
  body = body.replace(COVERAGE_RE, (_, json: string) => {
    try {
      coverage = JSON.parse(json)
    } catch {
      /* ignore a malformed report */
    }
    return ''
  })

  let priv: PrivateInfo | undefined
  body = body.replace(PRIVATE_RE, (_, json: string) => {
    try {
      priv = JSON.parse(json)
    } catch {
      /* ignore a malformed marker */
    }
    return ''
  })

  let web: WebLookup | undefined
  body = body.replace(WEB_RE, (_, json: string) => {
    try {
      web = JSON.parse(json)
    } catch {
      /* ignore a malformed marker */
    }
    return ''
  })

  let visual: VisualAnswer | PageVisual | ImageVisual | ExtractionVisual | ResearchVisual | undefined
  body = body.replace(VISUAL_RE, (_, json: string) => {
    try {
      visual = JSON.parse(json)
    } catch {
      /* malformed: the text version still shows */
    }
    return ''
  })

  let guard: GuardNotice | undefined
  body = body.replace(GUARD_RE, (_, json: string) => {
    try {
      guard = JSON.parse(json)
    } catch {
      /* ignore a malformed report */
    }
    return ''
  })
  // Apply the server's guard to what already streamed; the saved answer has the same edits.
  if (guard?.leaked) body = WITHHELD
  for (const url of guard?.blocked_urls ?? []) {
    const escaped = url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    body = body.replace(new RegExp(`\\[([^\\]]*)\\]\\(\\s*${escaped}[^)]*\\)`, 'g'), '$1 (link removed)').split(url).join('(link removed)')
  }

  const tools: string[] = []
  body = body.replace(TOOL_RE, (_, names: string) => {
    names.split(',').map((n) => n.trim()).filter(Boolean).forEach((n) => tools.push(n))
    return ''
  })
  // Hide a marker that is still arriving.
  body = body.replace(/\n?(⟦[^⟧]*|\[🔧[^\]]*)$/, '')

  return { answer: body.trimStart(), tools, steps, claims, perf, guard, route, visual, coverage, cached, web, private: priv, sessionId, rawSources, complete }
}

/** Old backend error payload for a missing index → friendly message. */
export function friendlyStreamError(answer: string): string | null {
  if (answer.includes('"detail"') && answer.includes('Document index not found')) {
    return "This document's index is missing, probably because storage was cleared. Re-upload it to chat again."
  }
  return null
}
