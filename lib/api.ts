import { parseDate } from './format'
import { waitingLabel } from './queue'
import type {
  Artifact,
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

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'

/** Anonymous per-browser identity; the backend scopes documents and sessions to it. */
export function getClientId(): string {
  if (typeof window === 'undefined') return ''
  let id = localStorage.getItem('documind_client_id')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('documind_client_id', id)
  }
  return id
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return { 'X-Client-Id': getClientId(), ...extra }
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: { ...headers(), ...(init.headers as Record<string, string>) },
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server. Is the backend running?')
  }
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

/** D5: import a web page or PDF link (the server fetches it with an SSRF guard). */
export function importDocumentFromUrl(url: string) {
  return request<{ id: string; filename: string; status: string; source_url: string }>('/api/documents/import-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
}

/** Upload with real byte-level progress (fetch can't report upload progress). */
export function uploadDocument(
  file: File,
  onProgress?: (fraction: number) => void,
): Promise<{ id: string; filename: string; status: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${API_BASE}/api/documents/upload`)
    xhr.setRequestHeader('X-Client-Id', getClientId())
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
  })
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
  documentId: string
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
}) {
  return fetch(`${API_BASE}/api/chat/`, {
    method: 'POST',
    headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      query: opts.query,
      document_id: opts.documentId,
      session_id: opts.sessionId || null,
      mode: opts.mode,
      ...(opts.voice && { voice: true }),
      ...(opts.language && { language: opts.language }),
      ...(opts.level && opts.level !== 'standard' && { level: opts.level }),
      ...(opts.web === false && { web: false }),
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
    res = await fetch(`${API_BASE}/api/voice/transcribe`, { method: 'POST', headers: headers(), body: form })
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
    documentId: s.document_id,
    documentName: docNames[s.document_id] || 'Removed document',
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
  messages: { role: 'user' | 'assistant'; content: string; mode: string | null; sources: any[]; created_at: string | null }[]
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

/** Download the conversation as Markdown (a fetch, because the owner check needs the client-id header). */
export async function downloadMarkdown(sessionId: string) {
  let res: Response
  try {
    res = await fetch(`${API_BASE}/api/export/${sessionId}.md`, { headers: headers() })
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
    res = await fetch(`${API_BASE}/api/documents/${docId}/actions.ics`, { headers: headers() })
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

export function searchEverything(q: string) {
  return request<SearchResults>(`/api/search/?q=${encodeURIComponent(q)}`)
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
