import { parseDate } from './format'
import { isPrivateMode, privateAnswer } from './private-llm'
import { waitingLabel } from './queue'
import type {
  LiveEvalReport,
  Artifact,
  CollectionDetail,
  VersionInfo,
  PinItem,
  CollectionMapState,
  NotebookReport,
  CollectionItem,
  PassageHit,
  ChatMode,
  DocumentItem,
  EvalSummary,
  FeatureInfo,
  FeedbackReason,
  FollowUps,
  QualityReport,
  RagSettings,
  SessionItem,
  Source,
  StorageStats,
  TemplateInfo,
} from './types'

import { accountReady, authHeader, hasToken, loadAccount } from './account'
import { API_BASE, getClientId } from './client-id'

export { API_BASE, getClientId }

/** The browser's anonymous id, plus the account's API token when signed in (A1: the API then acts for the account). */
function headers(extra: Record<string, string> = {}): Record<string, string> {
  return { 'X-Client-Id': getClientId(), ...authHeader(), ...extra }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

/** fetch with the identity headers; a sign-in token the API turned down is renewed once and the call retried. */
export async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  await accountReady()
  const send = () => fetch(url, { ...init, headers: { ...headers(), ...(init.headers as Record<string, string>) } })
  let res = await send()
  if (res.status === 401 && hasToken()) {
    await loadAccount(true)
    res = await send()
  }
  return res
}

/** Whether the last API read was a copy the offline worker saved earlier (public/sw.js), not the server answering. */
export const savedRead = { last: false }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await apiFetch(`${API_BASE}${path}`, init)
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server. Is the backend running?')
  }
  savedRead.last = res.headers.get('X-DocuMind-Saved') === '1'
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body?.detail === 'string' ? body.detail : detail
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail || `Request failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

// ── Mappers ────────────────────────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toDocument(d: any): DocumentItem {
  return {
    id: d.id,
    filename: d.filename,
    fileType: (d.file_type || '').toLowerCase(),
    sizeBytes: d.file_size ?? 0,
    status: d.status,
    uploadedAt: parseDate(d.upload_date),
    pages: d.page_count ?? 0,
    chunks: d.chunk_count ?? 0,
    summary: d.summary ?? '',
    demo: !!d.demo,
    ...(d.download_token && { downloadToken: d.download_token }),
    progress: d.progress || waitingLabel(d.queue_position),
    queuePosition: d.queue_position ?? undefined,
    ocrPages: d.ocr_pages || undefined,
    ocrSkippedPages: d.ocr_skipped_pages || undefined,
    error: d.error || undefined,
    sourceUrl: d.source_url || undefined,
    origin: d.origin || undefined,
    previousId: d.previous_id || undefined,
    language: d.language || undefined,
    privacy: d.privacy || undefined,
    media: d.media?.kind === 'youtube' && Array.isArray(d.media.timestamps) ? d.media : undefined,
  }
}

export function toSource(s: any, filename: string): Source {
  return {
    chunkId: s.chunk_id ?? 0,
    page: s.page ?? 0,
    score: typeof s.score === 'number' ? s.score : 0,
    rrfScore: s.rrf_score ?? 0,
    rerankScore: s.rerank_score ?? 0,
    text: s.text ?? '',
    docId: s.doc_id,
    filename,
    flagged: !!s.flagged,
    ...(s.origin === 'brief' && { origin: 'brief' as const }),
    ...((s.kind === 'table' || s.kind === 'figure') && { kind: s.kind as 'table' | 'figure' }),
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// ── Documents ──────────────────────────────────────────

export async function getDocuments(): Promise<DocumentItem[]> {
  const data = await request<unknown[]>('/api/documents/')
  return Array.isArray(data) ? data.map(toDocument) : []
}

/** D4: a short code the browser extension types to use this browser's library. */
export function startPairing() {
  return request<{ code: string; expires_in: number }>('/api/pair/start', { method: 'POST' })
}

/** PRD 2.2: the Telegram bot, if this server has one, and how many chats are linked to this library. */
export function getTelegramStatus() {
  return request<{ enabled: boolean; bot: string | null; linked: number }>('/api/telegram/status')
}

/** A one-time t.me link (10 minutes) that links the Telegram chat opening it to this library. */
export function makeTelegramLink() {
  return request<{ url: string; expires_in: number; bot: string }>('/api/telegram/link', { method: 'POST' })
}

export function unlinkTelegram() {
  return request<{ unlinked: number }>('/api/telegram/link', { method: 'DELETE' })
}

/** D5: import a web page or PDF link (the server fetches it with an SSRF guard). */
export function importDocumentFromUrl(url: string) {
  return request<{ id: string; filename: string; status: string; source_url: string }>('/api/documents/import-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
}

/** D6: a file picked in the Google Picker; the short-lived drive.file token is used once by the server, never kept. */
export function importDocumentFromDrive(fileId: string, accessToken: string) {
  return request<{ id: string; filename: string; status: string; source_url: string }>('/api/documents/import-drive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: fileId, access_token: accessToken }),
  })
}

/** A file picked in the Dropbox Chooser: the server downloads its temporary direct link once. */
export function importDocumentFromDropbox(url: string, name: string) {
  return request<{ id: string; filename: string; status: string; origin: string }>('/api/documents/import-dropbox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, name }),
  })
}

/** Upload with real byte-level progress (fetch can't report upload progress). */
export function uploadDocument(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<{ id: string; filename: string; status: string }> {
  return accountReady().then(() => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/api/documents/upload`)
    Object.entries(headers()).forEach(([k, v]) => xhr.setRequestHeader(k, v))
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) resolve(body)
        else reject(new ApiError(xhr.status, body?.detail || 'Upload failed'))
      } catch {
        reject(new ApiError(xhr.status, 'Upload failed'))
      }
    }
    xhr.onerror = () => reject(new ApiError(0, 'Cannot reach the DocuMind server.'))
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  }))
}

export function deleteDocument(id: string) {
  return request<{ success: boolean }>(`/api/documents/${id}`, { method: 'DELETE' })
}

export function renameDocument(id: string, filename: string) {
  return request<unknown>(`/api/documents/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename }),
  })
}

/** The original file. The API opens it only with the document's signed token (from the document list). */
export function getDownloadUrl(doc: Pick<DocumentItem, 'id' | 'downloadToken'>, inline = false) {
  const q = new URLSearchParams()
  if (inline) q.set('inline', 'true')
  if (doc.downloadToken) q.set('t', doc.downloadToken)
  const qs = q.toString()
  return `${API_BASE}/api/documents/${doc.id}/download${qs ? `?${qs}` : ''}`
}

// ── Chat ───────────────────────────────────────────────

export function sendMessage(opts: {
  query: string
  /** one document; empty for a chat across documents (the new chat screen) */
  documentId: string
  /** that chat's chosen documents; leave out to ask the whole library */
  documentIds?: string[]
  /** 2.1: a chat over a collection (wins over documentIds) */
  collectionId?: string
  sessionId?: string | null
  mode: ChatMode
  signal?: AbortSignal
  /** asked by voice: a short, plain answer that reads well aloud (T1) */
  voice?: boolean
  /** T4: the language speech-to-text heard ('hi' | 'en'); typed questions are detected by the server */
  language?: string
  /** U2: simple | expert (standard is the default and isn't sent) */
  level?: string
  /** C4: false turns the web lookup off for this question (the server's default is on) */
  web?: boolean
  /** connectors: false keeps this question out of the person's Notion (the composer's Notion switch) */
  notion?: boolean
}) {
  // Private mode: the answer is written in this browser; only the search happens on DocuMind's server
  if (isPrivateMode()) return Promise.resolve(privateAnswer(opts))
  return apiFetch(`${API_BASE}/api/chat/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: opts.query,
      ...(opts.documentId
        ? { document_id: opts.documentId }
        : opts.collectionId
          ? { collection_id: opts.collectionId }
          : opts.documentIds?.length
            ? { document_ids: opts.documentIds }
            : {}),
      session_id: opts.sessionId || null,
      mode: opts.mode,
      ...(opts.voice && { voice: true }),
      ...(opts.language && { language: opts.language }),
      ...(opts.level && opts.level !== 'standard' && { level: opts.level }),
      ...(opts.web === false && { web: false }),
      ...(opts.notion === false && { notion: false }),
    }),
    signal: opts.signal,
  })
}

/** T1: recorded audio -> text (+ language) via the server's Whisper, biased toward the open document's terms. */
export async function transcribeAudio(blob: Blob, filename: string, docId?: string) {
  const form = new FormData()
  form.append('audio', blob, filename)
  if (docId) form.append('doc_id', docId)
  let res: Response
  try {
    res = await apiFetch(`${API_BASE}/api/voice/transcribe`, { method: 'POST', body: form })
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) {
    let detail = 'Could not understand the recording.'
    try {
      detail = (await res.json())?.detail || detail
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<{ text: string; language: string | null; duration: number; model: string }>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function getChatSessions(docNames: Record<string, string> = {}): Promise<SessionItem[]> {
  const data = await request<any[]>('/api/chat/sessions')
  return (Array.isArray(data) ? data : []).map((s) => ({
    id: s.id,
    title: s.title || 'Untitled conversation',
    documentId: s.document_id || '',
    documentName: s.document_id
      ? docNames[s.document_id] || 'Removed document'
      : s.collection_id
        ? 'A collection'
        : Array.isArray(s.sources)
          ? `${s.sources.length} document${s.sources.length === 1 ? '' : 's'}`
          : 'Your library',
    sources: s.document_id || s.collection_id ? undefined : s.sources === 'all' || !s.sources ? 'all' : s.sources,
    ...(s.collection_id && { collectionId: s.collection_id }),
    messageCount: s.message_count || 0,
    createdAt: parseDate(s.created_at),
    updatedAt: parseDate(s.updated_at || s.created_at),
  }))
}

export async function getChatSession(id: string): Promise<any[] | null> {
  try {
    const data = await request<any[]>(`/api/chat/sessions/${id}`)
    return Array.isArray(data) ? data : null
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function deleteChatSession(id: string) {
  return request<{ success: boolean }>(`/api/chat/sessions/${id}`, { method: 'DELETE' })
}

// ── Feedback & quality ─────────────────────────────────

export function sendFeedback(messageId: string, rating: 1 | -1, reason?: FeedbackReason | null, comment?: string) {
  return request<{ message_id: string; rating: 1 | -1; reason: FeedbackReason | null }>('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message_id: messageId, rating, reason: reason ?? null, comment: comment?.trim() || null }),
  })
}

export function removeFeedback(messageId: string) {
  return request<{ success: boolean }>(`/api/feedback/${messageId}`, { method: 'DELETE' })
}

// ── Artifacts (generated views: brief, map, …) ─────────

/** The cached artifact for a document, or null if it was never generated. */
export async function getArtifact<P>(docId: string, kind: string, params?: Record<string, string>): Promise<Artifact<P> | null> {
  const query = params && Object.keys(params).length ? `?${new URLSearchParams(params)}` : ''
  try {
    return await request<Artifact<P>>(`/api/documents/${docId}/artifacts/${kind}${query}`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

export function createArtifact<P>(docId: string, kind: string, force = false, params?: Record<string, string>) {
  return request<Artifact<P>>(`/api/documents/${docId}/artifacts/${kind}${force ? '?force=true' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params ?? {}),
  })
}

/** D2: the one-click templates the server offers. */
export function listTemplates() {
  return request<TemplateInfo[]>('/api/templates')
}

export function getArtifactById<P>(id: string) {
  return request<Artifact<P>>(`/api/artifacts/${id}`)
}

/** Visuals 2: a signed, short-lived address for a generated page, served sandboxed by the API (never this origin). */
export async function getPageViewUrl(id: string): Promise<string> {
  const r = await request<{ path: string }>(`/api/artifacts/${id}/view`, { method: 'POST' })
  return `${API_BASE}${r.path}`
}

/** An artifact's file (S6: the overview MP3), as a blob: private documents need the client-id header. */
export async function getArtifactFile(id: string): Promise<Blob> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api/artifacts/${id}/file`, { headers: headers() })
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) throw new ApiError(res.status, 'Could not load the audio')
  return res.blob()
}

/** A copy of a document with the chosen kinds of personal data removed (the server applies real redactions). */
export async function downloadRedacted(docId: string, kinds: string[]): Promise<void> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api/documents/${docId}/redacted?kinds=${encodeURIComponent(kinds.join(','))}`, { headers: headers() })
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 409 ? 'The scan is still running.' : 'Could not make the redacted copy')
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'redacted'
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── Export & share (D3) ────────────────────────────────

export interface ShareLinkInfo {
  id: string
  path: string
  created_at: string | null
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface SharedConversation {
  title: string
  document: { id: string; filename: string; file_type: string; pages: number } | null
  created_at: string | null
  messages: { role: 'user' | 'assistant'; content: string; mode: string | null; sources: any[]; created_at: string | null; visual?: any }[]
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function createShareLink(sessionId: string) {
  return request<ShareLinkInfo>('/api/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId }),
  })
}

export function findShareLink(sessionId: string) {
  return request<ShareLinkInfo | null>(`/api/share?session_id=${encodeURIComponent(sessionId)}`)
}

export function revokeShareLink(id: string) {
  return request<{ success: boolean }>(`/api/share/${id}`, { method: 'DELETE' })
}

export function getSharedConversation(id: string) {
  return request<SharedConversation>(`/api/share/${id}`)
}

/** Visuals 2 in a shared conversation: a page or picture it contains (the page itself comes by signed link). */
export function getSharedArtifact<P>(shareId: string, id: string) {
  return request<Artifact<P>>(`/api/share/${shareId}/artifacts/${id}`)
}

export async function getSharedPageViewUrl(shareId: string, id: string): Promise<string> {
  const r = await request<{ path: string }>(`/api/share/${shareId}/artifacts/${id}/view`, { method: 'POST' })
  return `${API_BASE}${r.path}`
}

/** Download the conversation as Markdown (a fetch, because the owner check needs the client-id header). */
export async function downloadMarkdown(sessionId: string) {
  let res: Response
  try {
    res = await apiFetch(`${API_BASE}/api/export/${sessionId}.md`)
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) throw new ApiError(res.status, 'Could not export this conversation')
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'conversation.md'
  const url = URL.createObjectURL(await res.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** D1: the document's dated actions as an .ics file (a fetch: private documents need the client-id header). */
export async function downloadActionsCalendar(docId: string) {
  let res: Response
  try {
    res = await apiFetch(`${API_BASE}/api/documents/${docId}/actions.ics`)
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) {
    let detail = 'Could not make the calendar file'
    try {
      detail = (await res.json())?.detail || detail
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'actions.ics'
  const url = URL.createObjectURL(await res.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ── Source viewer (S2) ─────────────────────────────────

export function getChunk(docId: string, chunkId: number) {
  return request<{ chunk_id: number; page: number; text: string; span: [number, number] | null }>(
    `/api/documents/${docId}/chunks/${chunkId}`,
  )
}

export function getPageText(docId: string, page: number) {
  return request<{ page: number; text: string }>(`/api/documents/${docId}/pages/${page}/text`)
}

export function getFollowups(messageId: string) {
  return request<FollowUps & { message_id: string }>(`/api/chat/messages/${messageId}/followups`)
}

export function getQuality(days = 30) {
  return request<QualityReport>(`/api/quality?days=${days}`)
}

/** R4: groundedness of real answers, judged nightly on the server (numbers only). */
export function getLiveEval(days = 30) {
  return request<LiveEvalReport>(`/api/eval/live?days=${days}`)
}

/** What the backend can serve. Older backends have no /api/features: treat everything new as off. */
export async function getFeatures(): Promise<FeatureInfo | null> {
  try {
    return await request<FeatureInfo>('/api/features')
  } catch {
    return null
  }
}

// ── Settings & storage ─────────────────────────────────

export function getSettings() {
  return request<RagSettings>('/api/settings/')
}

export function updateSettings(settings: Partial<RagSettings>) {
  return request<{ success: boolean }>('/api/settings/', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  })
}

export function clearStorage() {
  return request<{ success: boolean }>('/api/settings/storage', { method: 'DELETE' })
}

export function getStorageStats() {
  return request<StorageStats>('/api/settings/storage-stats')
}

// ── Search & eval ──────────────────────────────────────

export interface SearchResults {
  documents: { id: string; filename: string }[]
  sessions: { id: string; title: string; document_id: string }[]
  messages: { id: string; session_id: string; document_id: string; preview: string }[]
}

export function searchEverything(q: string, limit = 5) {
  return request<SearchResults>(`/api/search/?q=${encodeURIComponent(q)}&limit=${limit}`)
}

/** Eval metrics for a document, or null if it was never evaluated. */
export async function getEvalSummary(docId: string): Promise<EvalSummary | null> {
  try {
    const r = await request<{ summary?: EvalSummary }>(`/api/eval/results/${docId}`)
    return r.summary ?? null
  } catch {
    return null
  }
}

export async function checkHealth(timeoutMs = 8000): Promise<boolean> {
  // A sleeping free-tier backend can hold the connection open while it boots; don't wait forever.
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: 'no-store', signal: ctrl.signal })
    return res.ok
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}

// ── Account (A1) ───────────────────────────────────────

export type DeviceLink = { id: string; label: 'extension' | 'assistant'; created_at: string; last_used_at: string | null }

export function getAccount() {
  return request<{ signed_in: boolean; provider?: string; created_at?: string; links?: DeviceLink[] }>('/api/account')
}

export function createDeviceLink(label: 'extension' | 'assistant') {
  return request<DeviceLink & { key: string }>('/api/account/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label }),
  })
}

export function revokeDeviceLink(id: string) {
  return request<{ success: boolean }>(`/api/account/links/${id}`, { method: 'DELETE' })
}

export function deleteAccount() {
  return request<{ deleted: { documents: number; sessions: number; links: number } }>('/api/account', { method: 'DELETE' })
}

// ── Connectors ─────────────────────────────────────────

export type ConnectorTool = {
  id: string
  label: string
  kind: 'read' | 'import' | 'act'
  default: 'on' | 'ask' | 'off'
  detail: string
  modes: ('on' | 'ask' | 'off')[]
}

export type ConnectorInfo = {
  id: string
  name: string
  category: 'notes' | 'files' | 'work' | 'code' | 'web' | 'ai'
  status: 'connect' | 'builtin' | 'planned'
  summary: string
  how: string
  sees: string
  tools: ConnectorTool[]
  open_in: string | null
  phase: string | null
  /** its tools are listed from the app once connected (Linear, Jira and Confluence) */
  discover?: boolean
  connected: boolean
  expired?: boolean
  label?: string | null
  connected_at?: string | null
  last_used_at?: string | null
  rules?: Record<string, 'on' | 'ask' | 'off'>
}

export type ConnectorActivity = { tool: string; actor: 'you' | 'assistant'; status: 'ok' | 'failed' | 'refused'; summary: string; at: string }
export type NotionHit = { id: string; title: string; url: string | null; edited: string | null }

export async function getConnectors(): Promise<{ available: boolean; connectors: ConnectorInfo[] } | null> {
  try {
    return await request<{ available: boolean; connectors: ConnectorInfo[] }>('/api/connectors')
  } catch {
    return null
  }
}

export function startConnect(id: string) {
  return request<{ url: string }>(`/api/connectors/${id}/connect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ return_to: `${window.location.origin}/connectors` }),
  })
}

export function disconnectConnector(id: string) {
  return request<{ success: boolean }>(`/api/connectors/${id}`, { method: 'DELETE' })
}

export function setConnectorRule(id: string, tool: string, mode: string) {
  return request<{ rules: Record<string, 'on' | 'ask' | 'off'> }>(`/api/connectors/${id}/rules`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool, mode }),
  })
}

export type ConnectorToolState = ConnectorTool & { mode: 'on' | 'ask' | 'off' }

/** What DocuMind can do in a connected app, each tool with this owner's rule. */
export function getConnectorTools(id: string) {
  return request<{ tools: ConnectorToolState[] }>(`/api/connectors/${id}/tools`)
}

export function getConnectorActivity(id: string) {
  return request<{ activity: ConnectorActivity[] }>(`/api/connectors/${id}/activity`)
}

/** The pages DocuMind can see in this person's Notion (no search words needed). */
export function getNotionPages() {
  return request<{ pages: NotionHit[] }>('/api/connectors/notion/pages')
}

export function searchNotion(query: string) {
  return request<{ results: NotionHit[] }>('/api/connectors/notion/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  })
}

export function importNotionPage(page: string) {
  return request<{ id: string; filename: string; status: string; source_url: string | null }>('/api/connectors/notion/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ page }),
  })
}

/** An act: call it only from the person's Approve on the preview. */
export function createNotionPage(title: string, content: string) {
  return request<{ url: string | null; title: string }>('/api/connectors/notion/pages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content }),
  })
}

// ── Action items into work apps (Linear, Jira) ─────────

export type TaskTarget = { id: string; name: string; key?: string; url?: string }

export function getLinearTeams() {
  return request<{ teams: TaskTarget[] }>('/api/connectors/linear/teams')
}

/* DocuMind's own sign-in for assistants (Claude.ai, ChatGPT…) that connect to its MCP server: the consent page. */
export type McpConsent = { client_id: string; redirect_uri: string; code_challenge: string; code_challenge_method: string; state?: string | null }

export function getMcpApp(clientId: string, redirectUri: string) {
  return request<{ name: string; callback_host: string; known: boolean }>(
    `/api/mcp-oauth/app?client_id=${encodeURIComponent(clientId)}&redirect_uri=${encodeURIComponent(redirectUri)}`,
  )
}

/** The person's Allow: returns where to send the browser (the assistant's callback with a single-use code). */
export function approveMcp(body: McpConsent) {
  return request<{ redirect: string }>('/api/mcp-oauth/approve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function denyMcp(body: McpConsent) {
  return request<{ redirect: string }>('/api/mcp-oauth/deny', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function getMcpConnections() {
  return request<{ connections: { id: string; name: string; connected_at: string; last_used_at: string | null }[] }>('/api/mcp-oauth/connections')
}

export function revokeMcpConnection(id: string) {
  return request<{ success: boolean }>(`/api/mcp-oauth/connections/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** "Update from Notion": fetch an imported page again; it's re-indexed only when it changed. */
export function refreshNotionDocument(docId: string) {
  return request<{ status: 'unchanged' | 'updating'; id: string }>(`/api/connectors/notion/refresh/${encodeURIComponent(docId)}`, { method: 'POST' })
}

export function getGithubRepos() {
  return request<{ repos: { id: string; name: string; private: boolean }[] }>('/api/connectors/github/repos')
}

export function getJiraSites() {
  return request<{ sites: TaskTarget[] }>('/api/connectors/atlassian/sites')
}

export function getJiraProjects(site: string) {
  return request<{ projects: { key: string; name: string }[] }>(`/api/connectors/atlassian/projects?site=${encodeURIComponent(site)}`)
}

/** An act: call it only from the person's Approve on the preview. Without `start` the event is all day. */
export function createCalendarEvent(body: { title: string; description: string; date: string; start?: string | null; minutes?: number; timezone?: string }) {
  return request<{ id: string | null; url: string | null; title: string }>('/api/connectors/calendar/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** An act: call it only from the person's Approve on the preview. */
export function createTask(
  app: 'linear' | 'atlassian' | 'github',
  body: { title: string; description: string; due?: string | null; team?: string; site?: string; project?: string; repo?: string },
) {
  return request<{ url: string | null; key: string | null }>(`/api/connectors/${app}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// ── 2.1 collections (workspaces) and passage search ──

const toCollection = (c: any): CollectionItem => ({
  id: c.id,
  name: c.name,
  description: c.description || '',
  documents: c.documents ?? 0,
  documentIds: c.document_ids ?? (c.document_list || []).map((d: any) => d.id),
  role: c.role ?? 'owner',
  people: c.people ?? 0,
  unread: c.unread ?? 0,
  createdAt: parseDate(c.created_at),
  updatedAt: parseDate(c.updated_at || c.created_at),
})

const toCollectionDetail = (c: any): CollectionDetail => ({
  ...toCollection(c),
  documentList: (c.document_list || []).map((d: any) => ({
    id: d.id, filename: d.filename, fileType: d.file_type, status: d.status, pages: d.pages ?? null,
    mine: d.mine ?? true, addedBy: d.added_by ?? null, ...(d.download_token && { downloadToken: d.download_token }),
  })),
})

export async function listCollections(): Promise<CollectionItem[]> {
  return (await request<any[]>('/api/collections')).map(toCollection)
}

export async function getCollection(id: string): Promise<CollectionDetail> {
  return toCollectionDetail(await request<any>(`/api/collections/${id}`))
}

export async function createCollection(name: string, documentIds: string[] = [], description = ''): Promise<CollectionDetail> {
  return toCollectionDetail(await request<any>('/api/collections', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description: description || null, document_ids: documentIds }),
  }))
}

export async function updateCollection(id: string, patch: { name?: string; description?: string }): Promise<CollectionDetail> {
  return toCollectionDetail(await request<any>(`/api/collections/${id}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
  }))
}

export function deleteCollection(id: string) {
  return request<{ success: boolean }>(`/api/collections/${id}`, { method: 'DELETE' })
}

export async function addToCollection(id: string, documentIds: string[]): Promise<CollectionDetail> {
  return toCollectionDetail(await request<any>(`/api/collections/${id}/documents`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document_ids: documentIds }),
  }))
}

export async function removeFromCollection(id: string, docId: string): Promise<CollectionDetail> {
  return toCollectionDetail(await request<any>(`/api/collections/${id}/documents/${docId}`, { method: 'DELETE' }))
}

/** Passages matching `q` across a collection, or the caller's whole library (no LLM call). */
export async function searchPassages(q: string, collectionId?: string, limit = 10): Promise<{ results: PassageHit[]; ms: number }> {
  const params = new URLSearchParams({ q, limit: String(limit), ...(collectionId && { collection_id: collectionId }) })
  const r = await request<any>(`/api/search/passages?${params}`)
  return {
    ms: r.ms ?? 0,
    results: (r.results || []).map((h: any) => ({
      docId: h.doc_id, docName: h.doc_name, page: h.page ?? null, chunkId: h.chunk_id, snippet: h.snippet, score: h.score,
    })),
  }
}


// ── 2.1 version compare ──

const toVersion = (v: any): VersionInfo => ({
  id: v.id, filename: v.filename, fileType: v.file_type, status: v.status, pages: v.pages ?? null,
  previousId: v.previous_id ?? null, uploaded: parseDate(v.uploaded),
})

/** The document's version chain, oldest first. */
export async function getVersions(docId: string): Promise<VersionInfo[]> {
  return (await request<{ versions: any[] }>(`/api/documents/${docId}/versions`)).versions.map(toVersion)
}

/** Say which document this one replaces (null unlinks); returns the chain. */
export async function setPreviousVersion(docId: string, previousId: string | null): Promise<VersionInfo[]> {
  return (await request<{ versions: any[] }>(`/api/documents/${docId}/previous`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ previous_id: previousId }),
  })).versions.map(toVersion)
}

// ── 2.1 notebook ──

const toPin = (p: any): PinItem => ({
  id: p.id, kind: p.kind, collectionId: p.collection_id ?? null, text: p.text, question: p.question ?? null,
  sources: p.sources || [], messageId: p.message_id ?? null, sessionId: p.session_id ?? null, docId: p.doc_id ?? null,
  docName: p.doc_name ?? null, chunkId: p.chunk_id ?? null, page: p.page ?? null, note: p.note || '', createdAt: parseDate(p.created_at),
})

export async function listPins(collectionId?: string): Promise<PinItem[]> {
  const q = collectionId ? `?collection_id=${encodeURIComponent(collectionId)}` : ''
  return (await request<any[]>(`/api/pins${q}`)).map(toPin)
}

export type PinTarget = { kind: 'answer'; messageId: string } | { kind: 'passage'; docId: string; chunkId: number }

export async function createPin(target: PinTarget, collectionId?: string | null, note = ''): Promise<PinItem> {
  const body = target.kind === 'answer'
    ? { kind: 'answer', message_id: target.messageId }
    : { kind: 'passage', doc_id: target.docId, chunk_id: target.chunkId }
  return toPin(await request<any>('/api/pins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, collection_id: collectionId || null, note }),
  }))
}

export async function updatePin(id: string, patch: { note?: string; collectionId?: string | null }): Promise<PinItem> {
  const body = { ...(patch.note !== undefined && { note: patch.note }), ...('collectionId' in patch && { move: true, collection_id: patch.collectionId }) }
  return toPin(await request<any>(`/api/pins/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
}

export function deletePin(id: string) {
  return request<{ success: boolean }>(`/api/pins/${id}`, { method: 'DELETE' })
}

export function writeNotebookReport(pinIds: string[], title = '') {
  return request<NotebookReport>('/api/pins/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin_ids: pinIds, title }),
  })
}

/** 2.1 collection map: `start` maps the documents that have no map yet. */
export function getCollectionMap(id: string, start = false) {
  return request<CollectionMapState>(`/api/collections/${id}/map`, { method: start ? 'POST' : 'GET' })
}
/* eslint-enable @typescript-eslint/no-explicit-any */
