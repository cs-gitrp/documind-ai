/**
 * The chat endpoint streams plain text:
 *   <answer tokens…>[\n[🔧 Used tool: a, b]\n]…\n__SESSION_ID__<id>__SOURCES__<json>
 * Agent mode interleaves tool markers. Chunks can split anywhere, including
 * inside a marker, so we always parse the whole buffer received so far.
 */

const TRAILER = '\n__SESSION_ID__'
const TOOL_RE = /\n?\[🔧 Used tool: ([^\]]*)\]\n?/g

export interface ParsedStream {
  answer: string
  tools: string[]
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

  const tools: string[] = []
  body = body.replace(TOOL_RE, (_, names: string) => {
    names.split(',').map((n) => n.trim()).filter(Boolean).forEach((n) => tools.push(n))
    return ''
  })
  // Hide a tool marker that is still arriving.
  body = body.replace(/\n?\[🔧[^\]]*$/, '')

  return { answer: body.trimStart(), tools, sessionId, rawSources, complete }
}

/** Old backend error payload for a missing index → friendly message. */
export function friendlyStreamError(answer: string): string | null {
  if (answer.includes('"detail"') && answer.includes('Document index not found')) {
    return "This document's index is missing, probably because storage was cleared. Re-upload it to chat again."
  }
  return null
}
