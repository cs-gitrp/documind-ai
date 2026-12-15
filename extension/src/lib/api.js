// DocuMind API client for the extension (D4). Every request carries the library id (X-Client-Id): the
// extension's own anonymous id, or the web app's id after pairing, so both show the same documents.
import { CONFIG } from '../config.js'

const DEFAULTS = { api: CONFIG.api, web: CONFIG.web, clientId: null, paired: false }

export async function getSettings() {
  const s = await chrome.storage.local.get(['api', 'web', 'clientId', 'paired', 'sessions'])
  const out = { ...DEFAULTS, ...s }
  if (!CONFIG.apis.includes(out.api)) out.api = CONFIG.api            // a server this build may not reach
  if (!CONFIG.webs.includes(out.web)) out.web = CONFIG.web
  if (!out.clientId) {
    out.clientId = crypto.randomUUID()
    await chrome.storage.local.set({ clientId: out.clientId, paired: false })
  }
  return out
}

export async function setSettings(patch) {
  await chrome.storage.local.set(patch)
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function call(path, init = {}) {
  const s = await getSettings()
  let res
  try {
    res = await fetch(`${s.api}${path}`, { ...init, headers: { 'X-Client-Id': s.clientId, ...(init.headers || {}) } })
  } catch {
    throw new ApiError(0, 'Can’t reach DocuMind. Check your connection; the server may be waking up (about a minute).')
  }
  if (!res.ok) {
    let detail = `DocuMind answered with an error (${res.status}).`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      /* not JSON */
    }
    if (res.status === 401) {
      // This device was unlinked from its account (or the id is refused): drop the key so the panel works
      // again as this browser's own library, and let the panel offer pairing.
      await setSettings({ clientId: crypto.randomUUID(), paired: false, sessions: {} })
      globalThis.dispatchEvent(new CustomEvent('documind:unlinked', { detail }))
    }
    throw new ApiError(res.status, detail)
  }
  return res
}

const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function listDocuments() {
  return (await call('/api/documents/')).json()
}

export async function importText({ title, url, kind, pages }) {
  return (await call('/api/documents/import-text', json({ title, url, kind, pages }))).json()
}

/** Check text (an email, a draft, a selection) against the library: each claim with its verdict and passage. */
export async function checkText(text) {
  return (await call('/api/check', json({ text }))).json()
}

export async function importUrl(url) {
  return (await call('/api/documents/import-url', json({ url }))).json()
}

/** The full passage behind a citation (chat sources carry only its first 300 characters). */
export async function getChunk(docId, chunkId) {
  return (await call(`/api/documents/${docId}/chunks/${chunkId}`)).json()
}

export async function claimPairing(code) {
  const s = await getSettings()
  // the first time, the pages this browser added on its own come along
  return (await call('/api/pair/claim', json({ code, ...(!s.paired && { library: s.clientId }) }))).json()
}

export async function features() {
  try {
    return (await (await call('/api/features')).json()).features || {}
  } catch {
    return {}
  }
}

/** Ask a question; returns the streaming Response (parsed by stream.js). */
export async function ask({ question, docId, sessionId, web = true, signal }) {
  return call('/api/chat/', {
    ...json({ query: question, document_id: docId, session_id: sessionId || null, mode: 'rag', web }),
    signal,
  })
}

export async function transcribe(blob, docId) {
  const form = new FormData()
  form.append('audio', blob, 'question.webm')
  if (docId) form.append('doc_id', docId)
  return (await call('/api/voice/transcribe', { method: 'POST', body: form })).json()
}

/** The conversation id for a document, so follow-up questions keep their context. */
export async function sessionFor(docId) {
  const { sessions = {} } = await chrome.storage.local.get('sessions')
  return sessions[docId] || null
}

export async function rememberSession(docId, sessionId) {
  const { sessions = {} } = await chrome.storage.local.get('sessions')
  sessions[docId] = sessionId
  await chrome.storage.local.set({ sessions })
}

export async function forgetSession(docId) {
  const { sessions = {} } = await chrome.storage.local.get('sessions')
  delete sessions[docId]
  await chrome.storage.local.set({ sessions })
}
