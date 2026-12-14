'use client'

import { useSyncExternalStore } from 'react'
import { API_BASE, getClientId } from './client-id'

/**
 * A1 optional sign-in, browser side.
 *
 * The Next.js server (auth.ts) holds the Auth.js session. GET /api/account/token says who is signed in and mints
 * a 10-minute token for the DocuMind API, which every API call then carries as `Authorization: Bearer`. The API
 * swaps in the account for the browser's anonymous id. Anonymous use is unchanged: no token, no header.
 *
 * On sign-in in a browser tab, this browser's anonymous documents and chats are claimed into the account first
 * (POST /api/account/claim), so the library loads already merged.
 */

export type AccountUser = { name: string | null; email: string | null; image: string | null; provider: string | null }
export type AccountState =
  | { status: 'loading' }
  | { status: 'off' }
  | { status: 'anonymous'; providers: ('google' | 'github')[] }
  | { status: 'signed_in'; user: AccountUser; account: string; providers: ('google' | 'github')[] }

let state: AccountState = { status: 'loading' }
let token: string | null = null
let expiresAt = 0
let inflight: Promise<AccountState> | null = null
let refreshTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function set(next: AccountState) {
  state = next
  listeners.forEach((l) => l())
}

const CLAIM_WAIT_MS = 5000

/** Move this browser's anonymous data into the account, once per tab session (re-running is harmless). */
async function claim(account: string, bearer: string): Promise<number> {
  const flag = `documind_claimed:${account}`
  if (sessionStorage.getItem(flag)) return 0
  const res = await fetch(`${API_BASE}/api/account/claim`, {
    method: 'POST',
    headers: { 'X-Client-Id': getClientId(), Authorization: `Bearer ${bearer}` },
  })
  if (!res.ok) return 0
  sessionStorage.setItem(flag, '1')
  const body = (await res.json()) as { moved?: Record<string, number> }
  return body.moved?.documents ?? 0
}

/** window event: this browser's anonymous documents were moved into the account (detail = how many). */
export const CLAIMED_EVENT = 'documind:claimed'

async function fetchAccount(): Promise<AccountState> {
  let next: AccountState
  try {
    const res = await fetch('/api/account/token', { cache: 'no-store', credentials: 'same-origin' })
    const body = res.ok ? await res.json() : { enabled: false }
    if (body.signed_in && body.token) {
      token = body.token
      expiresAt = Date.now() + (body.expires_in ?? 600) * 1000
      next = { status: 'signed_in', user: body.user, account: body.account, providers: body.providers ?? [] }
      if (refreshTimer) clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => void loadAccount(true), Math.max(30_000, (body.expires_in ?? 600) * 800))
      // Claim before the first library load, but never hold the app up on a sleeping server.
      // The workspace hears when documents moved (even after the wait) and reloads the library.
      const claimed = claim(body.account, body.token).catch(() => 0)
      void claimed.then((moved) => moved > 0 && window.dispatchEvent(new CustomEvent(CLAIMED_EVENT, { detail: moved })))
      await Promise.race([claimed, new Promise((r) => setTimeout(r, CLAIM_WAIT_MS))])
    } else {
      token = null
      expiresAt = 0
      next = body.enabled ? { status: 'anonymous', providers: body.providers ?? [] } : { status: 'off' }
    }
  } catch {
    // The web app's own server didn't answer (offline): carry on anonymously.
    token = null
    next = { status: 'off' }
  }
  set(next)
  return next
}

/** Who is signed in. `force` asks again (a new token, or after signing out). */
export function loadAccount(force = false): Promise<AccountState> {
  if (typeof window === 'undefined') return Promise.resolve(state)
  if (!force && state.status !== 'loading') return Promise.resolve(state)
  inflight ??= fetchAccount().finally(() => {
    inflight = null
  })
  return inflight
}

/** API calls wait for this once per page load, so the first request already acts for the right owner. */
export async function accountReady(): Promise<void> {
  if (typeof window === 'undefined') return
  if (state.status === 'loading') await loadAccount()
  else if (token && Date.now() > expiresAt - 60_000) await loadAccount(true)
}

/** The Authorization header for API calls, or nothing when anonymous. */
export function authHeader(): Record<string, string> {
  return token && Date.now() < expiresAt ? { Authorization: `Bearer ${token}` } : {}
}

export function hasToken(): boolean {
  return Boolean(token)
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      if (state.status === 'loading') void loadAccount()
      return () => listeners.delete(l)
    },
    () => state,
    () => state,
  )
}

/** After sign-out or account deletion: forget the token at once (the page reloads right after). */
export function forgetAccount() {
  token = null
  expiresAt = 0
  if (refreshTimer) clearTimeout(refreshTimer)
}
