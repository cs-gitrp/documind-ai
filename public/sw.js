/*
 * DocuMind offline support (PRD 2.3: installable app with offline reading).
 *
 * - The app's own pages and static files: network first, a cached copy when offline.
 * - Reading from the API (the library, chats, briefs, maps, passages, page text): network first; each successful
 *   read is kept, so what you opened before is readable offline. Writes (asking, uploading) always need the network.
 * - Nothing from other sites is cached, and nothing is cached across libraries: the cache key includes the
 *   library id the request carries (X-Client-Id), so another person on the same device never sees it.
 */
const VERSION = 'dm-offline-v4'
const SHELL = ['/', '/chat', '/documents', '/offline.html', '/icon.svg', '/icon-192.png']

self.addEventListener('install', (event) => {
  // one file failing (a redirect, a slow dev compile) mustn't stop the worker installing: cache each on its own
  event.waitUntil(
    caches
      .open(VERSION)
      .then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  )
})

const API_READS = [/\/api\/documents\/?$/, /\/api\/chat\/sessions/, /\/api\/artifacts\//, /\/api\/documents\/[^/]+\/(artifacts|chunks|pages)\//]

function cacheKey(request) {
  // one library's reads never answer another's: fold the library id into the key
  const lib = request.headers.get('X-Client-Id') || ''
  const url = new URL(request.url)
  url.searchParams.set('__lib', lib.slice(0, 64))
  return url.toString()
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const sameOrigin = url.origin === self.location.origin
  const apiRead = API_READS.some((re) => re.test(url.pathname))
  if (!sameOrigin && !apiRead) return
  if (sameOrigin && url.pathname.startsWith('/_next/webpack-hmr')) return
  // the web app's own API (sign-in tokens, Auth.js) is never cached: offline it simply fails and the app goes anonymous
  if (sameOrigin && url.pathname.startsWith('/api/')) return

  event.respondWith(
    (async () => {
      const key = apiRead ? cacheKey(req) : req.url
      try {
        const res = await fetch(req)
        if (res.ok && (res.type === 'basic' || res.type === 'cors')) {
          const copy = res.clone()
          caches.open(VERSION).then((c) => c.put(key, copy))
        }
        return res
      } catch (e) {
        const hit = await caches.match(key)
        // A saved API copy is marked, so the app can tell "the server answered" from "this is what it said last time"
        // (14 Dec: a saved library made the app say Connected with the server switched off).
        if (hit && apiRead) {
          const headers = new Headers(hit.headers)
          headers.set('X-DocuMind-Saved', '1')
          return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers })
        }
        if (hit) return hit
        if (req.mode === 'navigate') return (await caches.match('/offline.html')) || Response.error()
        throw e
      }
    })(),
  )
})
