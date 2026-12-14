import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/env'

/**
 * One rule for every crawler, search engines and AI assistants alike (GPTBot, OAI-SearchBot, ClaudeBot,
 * PerplexityBot, Google-Extended…): the public catalogue is meant to be found. Only private or per-visitor areas
 * are excluded. Sign-in, register and similar pages stay crawlable so crawlers can read their "noindex".
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/ar/admin', '/en/admin', '/ar/checkout', '/en/checkout', '/ar/cart', '/en/cart', '/ar/account', '/en/account', '/ar/order/', '/en/order/'],
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
