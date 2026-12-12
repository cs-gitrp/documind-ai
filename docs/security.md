# Web app security headers

Every page carries a Content-Security-Policy with a fresh nonce per request (`proxy.ts`), plus fixed headers
on every response (`next.config.mjs`).

## What the policy allows

| Directive | Allowed | Why |
|---|---|---|
| `script-src` | `'self'`, this request's nonce, `'strict-dynamic'`, `'wasm-unsafe-eval'` | Only scripts Next.js emitted for this page run; scripts they load (Vercel Analytics) are trusted in turn. Injected markup can't run code: inline event handlers and `<script>` in injected HTML are blocked. `'wasm-unsafe-eval'` lets WebAssembly compile (ONNX Runtime for hands-free voice detection, measured blocked without it); it doesn't allow `eval()` |
| `connect-src` | this site, the DocuMind API (`NEXT_PUBLIC_API_URL`) | Nothing else is fetched |
| `style-src` | `'self'`, `'unsafe-inline'` | React `style={{…}}` attributes can't carry a nonce; injected CSS is a much smaller risk than script |
| `img-src` | `'self'`, `blob:`, `data:` | |
| `media-src` | `'self'`, `blob:` | The audio overview's MP3 plays from a blob URL (it's fetched with the visitor's id header, so it can't be a plain link) |
| `frame-src` / `frame-ancestors` | none | Nothing is embedded, and DocuMind can't be framed (clickjacking) |
| `object-src`, `base-uri`, `form-action` | none / self / self | |

Fixed headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: strict-origin-when-cross-origin`, HSTS (2 years), `Cross-Origin-Opener-Policy: same-origin`,
and a `Permissions-Policy` that allows the microphone on this site only.

Pages render per request (the nonce needs it). That costs a little server time per page view; Vercel's free tier
covers it.

## Adding a feature that needs another origin

Add the origin to `EXTRA` in `proxy.ts` in the same pull request as the feature (for example Google sign-in and
the Drive picker need `frame-src` and `connect-src` entries; voice models fetched from a CDN need `connect-src`).
Then open every page the feature touches in a production build (`next build && next start`) with the browser
console open: a missing origin shows up as "Refused to … because it violates the following Content Security
Policy directive". `G:/chandan/.tools/shots/csp-check.mjs` checks the main pages, a chat and two injection shapes.

## The Natural voice worker

`/kokoro-worker.mjs` (opt-in "Natural voice", English) gets its own, narrower policy instead of the page's: a worker
loaded from a URL follows its own response's CSP. It may load scripts only from `cdn.jsdelivr.net` (kokoro-js, pinned
1.2.1), fetch only from jsDelivr and the Hugging Face CDN (the model), and compile WebAssembly; `default-src 'none'`
covers everything else. With the page policy it couldn't load at all ("Failed to fetch", measured 9 Dec 2026).

