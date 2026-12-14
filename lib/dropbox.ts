'use client'

/**
 * Import from Dropbox, browser side: the Dropbox Chooser.
 *
 * The Chooser needs only a public app key (NEXT_PUBLIC_DROPBOX_APP_KEY, mapped from DROPBOX_APP_KEY in
 * next.config.mjs) and this site listed under the app's "Chooser/Saver domains". DocuMind gets no Dropbox sign-in:
 * for each picked file the Chooser gives a temporary direct link, which the API downloads once.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    Dropbox?: any
  }
}

const APP_KEY = process.env.NEXT_PUBLIC_DROPBOX_APP_KEY || ''
export const dropboxConfigured = Boolean(APP_KEY)
export const MAX_DROPBOX_PICKS = 5

export type DropboxPick = { name: string; link: string; bytes: number }

let loading: Promise<void> | null = null

/** Load the Chooser ahead of the click: it opens a popup, which browsers allow only straight from a click. */
export function preloadDropbox(): Promise<void> {
  if (typeof window === 'undefined' || !dropboxConfigured) return Promise.resolve()
  if (window.Dropbox) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const el = document.createElement('script')
    el.id = 'dropboxjs'
    el.src = 'https://www.dropbox.com/static/api/2/dropins.js'
    el.async = true
    el.dataset.appKey = APP_KEY
    el.onload = () => resolve()
    el.onerror = () => {
      loading = null
      el.remove()
      reject(new Error('Dropbox couldn’t be loaded. Check your connection or ad blocker.'))
    }
    document.head.appendChild(el)
  })
  return loading
}

/** Whether the click can open the Chooser right now (the script has loaded). */
export function dropboxReady(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Dropbox?.choose)
}

/**
 * Open the Chooser. Call it directly from a click handler, after dropboxReady().
 * Resolves with the picked files, or null if the person closed it.
 */
export function pickFromDropbox(): Promise<DropboxPick[] | null> {
  return new Promise((resolve, reject) => {
    if (!dropboxReady()) return reject(new Error('Dropbox is still loading. Try again in a moment.'))
    if (window.Dropbox.isBrowserSupported && !window.Dropbox.isBrowserSupported()) {
      return reject(new Error('This browser can’t open the Dropbox picker.'))
    }
    window.Dropbox.choose({
      linkType: 'direct',
      multiselect: true,
      folderselect: false,
      extensions: ['.pdf', '.docx', '.txt', '.md'],
      sizeLimit: 25 * 1024 * 1024,
      success: (files: { name: string; link: string; bytes: number }[]) =>
        resolve(files.slice(0, MAX_DROPBOX_PICKS).map((f) => ({ name: f.name, link: f.link, bytes: f.bytes }))),
      cancel: () => resolve(null),
    })
  })
}
