/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // Every response, static files included. The Content-Security-Policy is per request, in proxy.ts.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          // the microphone is for asking by voice on this site only; nothing else is used
          { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()' },
          // the Google Picker's and Dropbox Chooser's sign-in popups talk back to this page; still isolated otherwise
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
    ]
  },
  // D6: the Google Picker runs in the browser and needs these public values (the OAuth client id, the API key
  // restricted to the Picker API and this site, and the project number). GOOGLE_CLIENT_SECRET is never exposed.
  // Either name works: NEXT_PUBLIC_GOOGLE_* as set on Vercel, or GOOGLE_* as in the backend's .env (empty one never wins).
  env: {
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || '',
    NEXT_PUBLIC_GOOGLE_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_API_KEY || process.env.GOOGLE_API_KEY || '',
    NEXT_PUBLIC_GOOGLE_APP_ID: process.env.NEXT_PUBLIC_GOOGLE_APP_ID || process.env.GOOGLE_APP_ID || '',
    // Dropbox Chooser: a public app key (the Dropbox app lists this site under "Chooser/Saver domains").
    NEXT_PUBLIC_DROPBOX_APP_KEY: process.env.NEXT_PUBLIC_DROPBOX_APP_KEY || process.env.DROPBOX_APP_KEY || '',
  },
}

export default nextConfig
