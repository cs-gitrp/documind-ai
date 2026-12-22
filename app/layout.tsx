import { Tips } from '@/components/shared/tips'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import { Geist, Geist_Mono, Herr_Von_Muellerhoff, Newsreader } from 'next/font/google'
import { AppShell } from '@/components/layout/app-shell'
import { SiteCursor } from '@/components/layout/site-cursor'
import { themeInitScript } from '@/lib/theme'
import './globals.css'
import '@/components/documents/library.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })
// the book italic: one accent word in a headline
const newsreader = Newsreader({ variable: '--font-newsreader', subsets: ['latin'], style: ['italic'], weight: ['400'] })
// the signature at the foot of the reading pages; fetched only where it's drawn
const signature = Herr_Von_Muellerhoff({ variable: '--font-signature', subsets: ['latin'], weight: ['400'], preload: false })

// the public address, for link previews: Vercel says it, or NEXT_PUBLIC_SITE_URL does
const SITE = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3100')
const ABOUT = 'Ask your documents anything. Every answer shows you the exact line it came from.'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  applicationName: 'DocuMind', // the browser extension knows DocuMind's own pages by it
  authors: [{ name: 'Chandan Singh', url: 'https://github.com/cs-gitrp' }],
  creator: 'Chandan Singh',
  publisher: 'Chandan Singh',
  other: { copyright: '© 2026 Chandan Singh. All rights reserved.' },
  title: {
    default: 'DocuMind: answers grounded in your documents',
    template: '%s · DocuMind',
  },
  description: ABOUT,
  openGraph: { type: 'website', siteName: 'DocuMind', title: 'Ask your documents anything', description: ABOUT, images: [{ url: '/og.png', width: 1200, height: 630, alt: 'DocuMind: ask your documents anything' }] },
  twitter: { card: 'summary_large_image', title: 'Ask your documents anything', description: ABOUT, images: ['/og.png'] },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-icon.png?v=2',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf8f4' },
    { media: '(prefers-color-scheme: dark)', color: '#1c1b19' },
  ],
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // proxy.ts sets a fresh CSP nonce per request; inline scripts run only with it (this also makes pages dynamic)
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} ${signature.variable}`}
    >
      <head>
        {/* browsers hide a nonce from the DOM (it reads back as ""), so hydration would always see a mismatch */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans antialiased">
        <AppShell>{children}</AppShell>
        <SiteCursor />
        <Tips />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
