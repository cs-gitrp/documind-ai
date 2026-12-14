import { createHash } from 'node:crypto'
import NextAuth from 'next-auth'
import GitHub from 'next-auth/providers/github'
import Google from 'next-auth/providers/google'
import type { Provider } from 'next-auth/providers'

/**
 * A1 optional sign-in (Auth.js, JWT sessions, no database here).
 *
 * The session cookie holds `acct` ("<provider>:<provider account id>") and `eh` (a SHA-256 of the lower-cased
 * email). /api/account/token turns that into a 10-minute token for the DocuMind API, signed with API_AUTH_SECRET.
 * The API stores the email hash only. Provider access tokens are never kept: Drive import (D6) gets its own
 * short-lived token from Google in the browser.
 *
 * Sign-in is on only when a provider's keys, AUTH_SECRET and API_AUTH_SECRET are all set; without them the app
 * stays anonymous exactly as before.
 */
const providers: Provider[] = []
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(Google({ clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }))
}
if (process.env.GITHUB_ID && process.env.GITHUB_SECRET) {
  providers.push(GitHub({ clientId: process.env.GITHUB_ID, clientSecret: process.env.GITHUB_SECRET }))
}

export const signInProviders = providers.map((p) => (typeof p === 'function' ? p() : p).id as 'google' | 'github')
export const authConfigured =
  providers.length > 0 && Boolean(process.env.AUTH_SECRET) && (process.env.API_AUTH_SECRET?.length ?? 0) >= 32

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 3600 },
  pages: { signIn: '/settings', error: '/settings' },
  callbacks: {
    jwt({ token, account, user }) {
      if (account) {
        token.acct = `${account.provider}:${account.providerAccountId}`
        const email = user?.email || token.email
        token.eh = email ? createHash('sha256').update(email.trim().toLowerCase()).digest('hex') : undefined
        token.provider = account.provider
      }
      return token
    },
    session({ session, token }) {
      return { ...session, acct: token.acct as string | undefined, eh: token.eh as string | undefined, provider: token.provider as string | undefined }
    },
  },
})
