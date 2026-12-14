export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000'

/** Anonymous per-browser identity; the backend scopes documents and sessions to it (or to the account, A1). */
export function getClientId(): string {
  if (typeof window === 'undefined') return ''
  let id = localStorage.getItem('documind_client_id')
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem('documind_client_id', id)
  }
  return id
}
