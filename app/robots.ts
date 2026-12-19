import type { MetadataRoute } from 'next'

/** Public pages may be found; anything reached only by a private link, or that shows someone's library, may not. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/share/', '/print/', '/join', '/authorize', '/chat', '/documents', '/collections', '/notebook', '/history', '/settings', '/compare', '/changes', '/api/'] } }
}
