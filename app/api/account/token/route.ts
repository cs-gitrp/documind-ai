import { createHmac } from 'node:crypto'
import { auth, authConfigured, signInProviders } from '@/auth'

export const dynamic = 'force-dynamic'

const TTL = 600 // seconds; the browser asks for a new one before it runs out

const b64url = (data: string | Buffer) => Buffer.from(data).toString('base64url')

/** HS256 JWT the DocuMind API verifies (services/accounts.py: iss, aud, sub, iat, exp, eh). */
function mint(sub: string, eh?: string): string {
  const now = Math.floor(Date.now() / 1000)
  const claims: Record<string, unknown> = { iss: 'documind-web', aud: 'documind-api', sub, iat: now, exp: now + TTL }
  if (eh) claims.eh = eh
  const body = `${b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`
  const sig = createHmac('sha256', process.env.API_AUTH_SECRET as string).update(body).digest('base64url')
  return `${body}.${sig}`
}

/**
 * A1: who is signed in, plus a short-lived token for the API. Same-origin only (the session cookie is
 * SameSite=Lax and this answers GET with no side effects), and never cached.
 */
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' }
  if (!authConfigured) return Response.json({ signed_in: false, enabled: false, providers: [] }, { headers })
  const session = await auth()
  const acct = (session as { acct?: string } | null)?.acct
  if (!session || !acct) return Response.json({ signed_in: false, enabled: true, providers: signInProviders }, { headers })
  const s = session as { eh?: string; provider?: string }
  return Response.json(
    {
      signed_in: true,
      enabled: true,
      providers: signInProviders,
      token: mint(acct, s.eh),
      expires_in: TTL,
      account: acct.replace(/:.*/, '') + ':' + createHmac('sha256', 'documind-tab').update(acct).digest('hex').slice(0, 12),
      user: { name: session.user?.name ?? null, email: session.user?.email ?? null, image: session.user?.image ?? null, provider: s.provider ?? null },
    },
    { headers },
  )
}
