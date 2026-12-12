// Parse DocuMind's chat stream (the same format the web app reads, see lib/chat-stream.ts there):
//   <answer tokens, with markers ⟦step {..}⟧ ⟦route {..}⟧ ⟦coverage {..}⟧ ⟦web {..}⟧ ...>\n__SESSION_ID__<id>__SOURCES__<json>
// Chunks can split anywhere, so the whole buffer received so far is parsed each time.

const TRAILER = '\n__SESSION_ID__'
const MARKER = /\n?⟦(\w+) ([\s\S]*?)⟧\n?/g
export const WEB_LABEL = '**From the web** · not from your document'

export function parseStream(buffer) {
  let body = buffer
  let sessionId = null
  let sources = null
  let complete = false
  const t = buffer.indexOf(TRAILER)
  if (t !== -1) {
    body = buffer.slice(0, t)
    const [id, json] = buffer.slice(t + TRAILER.length).split('__SOURCES__')
    if (json !== undefined) {
      sessionId = id || null
      try {
        sources = JSON.parse(json)
        complete = true
      } catch {
        /* sources still arriving */
      }
    }
  } else {
    for (let k = Math.min(TRAILER.length - 1, body.length); k > 0; k--) {
      if (TRAILER.startsWith(body.slice(-k))) {
        body = body.slice(0, -k)
        break
      }
    }
  }
  const markers = {}
  body = body.replace(MARKER, (_, name, json) => {
    try {
      markers[name] = JSON.parse(json)
    } catch {
      /* a malformed marker is ignored */
    }
    return ''
  })
  body = body.replace(/\n?⟦[^⟧]*$/, '')            // a marker still arriving
  if (markers.guard?.leaked) {
    body = "This answer was withheld because it repeated DocuMind's internal instructions, which usually means the page tried to manipulate the model."
  }
  const i = body.indexOf(WEB_LABEL)
  const answer = (i === -1 ? body : body.slice(0, i)).trim()
  const webText = i === -1 ? null : body.slice(i + WEB_LABEL.length).trim()
  return { answer, webText, web: markers.web, route: markers.route, sessionId, sources, complete }
}
