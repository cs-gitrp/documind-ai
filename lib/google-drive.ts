'use client'

/**
 * D6 import from Google Drive, browser side: the Google Picker with a `drive.file` token.
 *
 * Google Identity Services asks for a token for the `drive.file` scope only, which reaches just the files the person
 * picks. That needs no Google app verification and doesn't depend on being signed in to DocuMind. The Picker shows
 * their Drive; each picked file's id and the token go to the API once (importDocumentFromDrive), which downloads
 * the file and never stores the token. The token stays in memory for its hour, so a second import doesn't ask again.
 *
 * Needs NEXT_PUBLIC_GOOGLE_CLIENT_ID, NEXT_PUBLIC_GOOGLE_API_KEY (restricted to the Picker API and this site) and
 * NEXT_PUBLIC_GOOGLE_APP_ID (the Cloud project number), mapped from GOOGLE_* in next.config.mjs.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    gapi?: any
    google?: any
  }
}

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_API_KEY || ''
const APP_ID = process.env.NEXT_PUBLIC_GOOGLE_APP_ID || ''
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const MAX_PICKS = 5

/** What the server can import (services/drive_import.py); the Picker hides everything else. */
const MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.presentation',
].join(',')

export const driveConfigured = Boolean(CLIENT_ID && API_KEY && APP_ID)

export type PickedFile = { id: string; name: string; mimeType: string }

const scripts = new Map<string, Promise<void>>()
function loadScript(src: string): Promise<void> {
  let p = scripts.get(src)
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const el = Object.assign(document.createElement('script'), { src, async: true, defer: true })
      el.onload = () => resolve()
      el.onerror = () => {
        scripts.delete(src)
        reject(new Error('Google Drive couldn’t be loaded. Check your connection or ad blocker.'))
      }
      document.head.appendChild(el)
    })
    scripts.set(src, p)
  }
  return p
}

let ready: Promise<void> | null = null
/** Load the Picker and Google sign-in scripts ahead of the click, so the consent popup opens from the click itself. */
export function preloadDrive(): Promise<void> {
  ready ??= Promise.all([
    loadScript('https://accounts.google.com/gsi/client'),
    loadScript('https://apis.google.com/js/api.js').then(
      () => new Promise<void>((resolve, reject) => window.gapi.load('picker', { callback: resolve, onerror: reject })),
    ),
  ]).then(() => undefined)
  ready.catch(() => {
    ready = null
  })
  return ready
}

let token: { value: string; expiresAt: number } | null = null

function getToken(): Promise<string> {
  if (token && Date.now() < token.expiresAt - 60_000) return Promise.resolve(token.value)
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r: { access_token?: string; expires_in?: number; error?: string }) => {
        if (!r.access_token) return reject(new Error(r.error === 'access_denied' ? 'cancelled' : 'Google didn’t give access.'))
        token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 }
        resolve(r.access_token)
      },
      error_callback: (e: { type?: string }) =>
        reject(new Error(e?.type === 'popup_closed' ? 'cancelled' : 'The Google window was blocked. Allow pop-ups and try again.')),
    })
    client.requestAccessToken({ prompt: token ? '' : undefined })
  })
}

/**
 * Ask for access (first time only) and let the person pick up to MAX_PICKS files.
 * Resolves with the picks and the token to send, or null if they closed the Picker. Throws with a readable message.
 */
export async function pickFromDrive(): Promise<{ files: PickedFile[]; token: string } | null> {
  if (!driveConfigured) throw new Error('Google Drive isn’t set up on this site.')
  await preloadDrive()
  let access: string
  try {
    access = await getToken()
  } catch (e) {
    if (e instanceof Error && e.message === 'cancelled') return null
    throw e
  }
  const g = window.google
  return new Promise((resolve) => {
    const view = new g.picker.DocsView(g.picker.ViewId.DOCS)
      .setMimeTypes(MIME_TYPES)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(false)
      .setMode(g.picker.DocsViewMode.LIST)
    const picker = new g.picker.PickerBuilder()
      .addView(view)
      .addView(new g.picker.DocsView(g.picker.ViewId.RECENTLY_PICKED).setMimeTypes(MIME_TYPES))
      .enableFeature(g.picker.Feature.MULTISELECT_ENABLED)
      .setMaxItems(MAX_PICKS)
      .setOAuthToken(access)
      .setDeveloperKey(API_KEY)
      .setAppId(APP_ID)
      .setOrigin(window.location.origin)
      .setTitle('Import from Google Drive')
      .setCallback((data: any) => {
        const action = data[g.picker.Response.ACTION]
        if (action === g.picker.Action.PICKED) {
          const docs: any[] = data[g.picker.Response.DOCUMENTS] ?? []
          resolve({
            files: docs.map((d) => ({ id: d[g.picker.Document.ID], name: d[g.picker.Document.NAME], mimeType: d[g.picker.Document.MIME_TYPE] })),
            token: access,
          })
        } else if (action === g.picker.Action.CANCEL) {
          resolve(null)
        }
      })
      .build()
    picker.setVisible(true)
  })
}

/** A token Google rejected (revoked access): forget it so the next pick asks again. */
export function forgetDriveToken() {
  token = null
}
