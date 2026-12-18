import { ApiError, apiFetch } from './api'
import { API_BASE } from './client-id'
import { parseDate } from './format'

/** 2.3 team spaces: members, invite links and comments of a collection (backend routers/team.py). */

export type TeamRole = 'owner' | 'editor' | 'viewer'

export interface TeamMember {
  /** null: an owner who hasn't said what to be called yet */
  id: string | null
  name: string
  role: TeamRole
  you: boolean
}

export interface TeamInvite {
  id: string
  role: 'editor' | 'viewer'
  uses: number
  expiresAt: Date
}

export interface Team {
  role: TeamRole
  members: TeamMember[]
  invites: TeamInvite[]
  /** the caller has a display name here */
  named: boolean
}

export interface InvitePreview {
  /** set when the caller is already in */
  collectionId: string | null
  name: string
  role: 'editor' | 'viewer'
  invitedBy: string
  members: number
  documents: number
}

export interface CommentReply {
  id: string
  author: string
  body: string
  mine: boolean
  canDelete: boolean
  deleted: boolean
  edited: boolean
  createdAt: Date
}

export interface CommentThread extends CommentReply {
  docId: string | null
  docName: string | null
  chunkId: number | null
  page: number | null
  quote: string | null
  resolved: boolean
  replies: CommentReply[]
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await apiFetch(`${API_BASE}/api/collections${path}`, {
      method,
      ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the DocuMind server.')
  }
  if (!res.ok) {
    const detail = await res.json().then((b) => b?.detail, () => null)
    throw new ApiError(res.status, typeof detail === 'string' ? detail : 'That didn’t work. Try again in a moment.')
  }
  return res.json() as Promise<T>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toTeam = (t: any): Team => ({
  role: t.role,
  named: !!t.named,
  members: (t.members || []).map((m: any) => ({ id: m.id, name: m.name, role: m.role, you: !!m.you })),
  invites: (t.invites || []).map((i: any) => ({ id: i.id, role: i.role, uses: i.uses ?? 0, expiresAt: parseDate(i.expires_at) })),
})

const toReply = (c: any): CommentReply => ({
  id: c.id, author: c.author || '', body: c.body || '', mine: !!c.mine, canDelete: !!c.can_delete, deleted: !!c.deleted,
  edited: !!c.edited, createdAt: parseDate(c.created_at),
})

const toThreads = (r: any): CommentThread[] =>
  (r.threads || []).map((t: any) => ({
    ...toReply(t), docId: t.doc_id ?? null, docName: t.doc_name ?? null, chunkId: t.chunk_id ?? null, page: t.page ?? null,
    quote: t.quote ?? null, resolved: !!t.resolved, replies: (t.replies || []).map(toReply),
  }))

// ── Members and links ──

export const getTeam = async (id: string) => toTeam(await call<any>('GET', `/${id}/team`))
export const setTeamName = async (id: string, name: string) => toTeam(await call<any>('PUT', `/${id}/team/me`, { name }))
export const createInvite = (id: string, role: 'editor' | 'viewer') => call<{ id: string; token: string }>('POST', `/${id}/team/invites`, { role })
export const revokeInvite = (id: string, inviteId: string) => call<unknown>('DELETE', `/${id}/team/invites/${inviteId}`)
export const setMemberRole = async (id: string, memberId: string, role: 'editor' | 'viewer') =>
  toTeam(await call<any>('PATCH', `/${id}/team/members/${memberId}`, { role }))
export const removeMember = (id: string, memberId: string) => call<unknown>('DELETE', `/${id}/team/members/${memberId}`)

/** The token sits after "#", which browsers never send to a server, so it can't end up in anyone's logs. */
export const inviteUrl = (token: string) => `${window.location.origin}/join#${token}`

export async function previewInvite(token: string): Promise<InvitePreview> {
  const p = await call<any>('POST', '/invites/preview', { token })
  return { collectionId: p.collection_id, name: p.name, role: p.role, invitedBy: p.invited_by, members: p.members, documents: p.documents }
}

export const acceptInvite = async (token: string, name: string) =>
  (await call<{ collection_id: string }>('POST', '/invites/accept', { token, name })).collection_id

// ── Comments ──

export const listComments = async (id: string) => toThreads(await call<any>('GET', `/${id}/comments`))

export const addComment = async (id: string, c: { body: string; parentId?: string; docId?: string; chunkId?: number }) =>
  toThreads(await call<any>('POST', `/${id}/comments`, { body: c.body, parent_id: c.parentId, doc_id: c.docId, chunk_id: c.chunkId }))

export const changeComment = async (id: string, commentId: string, patch: { body?: string; resolved?: boolean }) =>
  toThreads(await call<any>('PATCH', `/${id}/comments/${commentId}`, patch))

export const deleteComment = async (id: string, commentId: string) => toThreads(await call<any>('DELETE', `/${id}/comments/${commentId}`))
/* eslint-enable @typescript-eslint/no-explicit-any */

/** The name this person used last, offered the next time one is needed. Kept in this browser only. */
const NAME_KEY = 'documind_team_name'
export const lastTeamName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || ''
  } catch {
    return ''
  }
}
export const rememberTeamName = (name: string) => {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {
    /* private window */
  }
}
