import { NextRequest, NextResponse } from 'next/server'

/**
 * Content-Security-Policy with a fresh nonce per request (Next.js 16 proxy; docs/security.md explains it).
 *
 * Scripts run only if Next.js emitted them for this response (nonce + 'strict-dynamic'), so an injected
 * script can't run, nor read the visitor's library id from localStorage. The page may talk only to this site
 * and the DocuMind API. A feature that needs another origin (sign-in, Drive, Dropbox, voice models) adds it
 * to EXTRA below in the PR that ships it.
 */
const API = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000').origin
  } catch {
    return ''
  }
})()

const EXTRA: Record<string, string[]> = {
  // Private mode (lib/private-llm.ts): WebLLM downloads the model's weights from Hugging Face and its compiled
  // WebGPU library from the MLC repo on GitHub, once, into the browser's cache
  'connect-src': ['https://huggingface.co', 'https://*.huggingface.co', 'https://*.hf.co', 'https://raw.githubusercontent.com'],
  // A1 sign-in: the account's profile picture from Google or GitHub (sidebar, Settings)
  'img-src': ['https://lh3.googleusercontent.com', 'https://avatars.githubusercontent.com'],
  // D6 Google Drive: the Picker's iframe and Google sign-in's frames (their scripts load through 'strict-dynamic')
  'frame-src': ['https://docs.google.com', 'https://accounts.google.com', 'https://content.googleapis.com'],
}

export function csp(nonce: string, dev = process.env.NODE_ENV === 'development'): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'strict-dynamic': scripts loaded by a trusted script (Vercel Analytics) are trusted too; host lists are ignored
    // 'wasm-unsafe-eval' lets WebAssembly compile (ONNX Runtime for hands-free voice detection); it does not allow eval()
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(dev ? ["'unsafe-eval'"] : [])],
    // React style={{}} attributes can't carry a nonce; injected CSS is a far smaller risk than script
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'blob:', 'data:', ...EXTRA['img-src']],
    // S6: the audio overview plays its MP3 from a blob URL (fetched with the client-id header)
    'media-src': ["'self'", 'blob:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'", API, ...(dev ? ['ws:'] : []), ...EXTRA['connect-src']].filter(Boolean),
    // Visuals 2 generated pages are framed from the API (sandboxed there by its own CSP, never this origin)
    'frame-src': ["'none'", API, ...EXTRA['frame-src']].filter(Boolean).filter((v, _i, all) => v !== "'none'" || all.length === 1),
    // the offline service worker and the voice workers load from this site only ('strict-dynamic' makes the
    // script-src fallback for workers unreliable, so it's explicit)
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    ...(dev ? {} : { 'upgrade-insecure-requests': [] }),
  }
  return Object.entries(directives)
    .map(([k, v]) => [k, ...v].join(' '))
    .join('; ')
}

/**
 * T1 "Natural voice": the Kokoro worker imports kokoro-js from jsDelivr and downloads its model from the Hugging Face
 * CDN, so its own policy (a worker loaded from a URL follows its response's CSP, not the page's) allows exactly those
 * hosts, plus compiling WebAssembly, and nothing else. Measured: the page policy blocks it ("Failed to fetch").
 */
export const KOKORO_WORKER = '/kokoro-worker.mjs'
export const KOKORO_WORKER_CSP = [
  "default-src 'none'",
  "script-src https://cdn.jsdelivr.net 'wasm-unsafe-eval'",
  'connect-src https://cdn.jsdelivr.net https://huggingface.co https://*.huggingface.co https://*.hf.co',
].join('; ')

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === KOKORO_WORKER) {
    const response = NextResponse.next()
    response.headers.set('Content-Security-Policy', KOKORO_WORKER_CSP)
    return response
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
  const policy = csp(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('Content-Security-Policy', policy)   // Next.js reads the nonce from here while rendering
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

export const config = {
  matcher: [
    {
      // pages only: static files and prefetches don't need a policy of their own
      source: '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
