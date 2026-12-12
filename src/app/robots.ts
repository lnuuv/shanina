import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/env'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/ar/admin', '/en/admin', '/ar/checkout', '/en/checkout', '/ar/cart', '/en/cart', '/ar/account', '/en/account', '/ar/order/', '/en/order/'],
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
