import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/env'
import { locales } from '@/lib/i18n/config'
import { getSitemapData } from '@/lib/data/catalog'

export const revalidate = 3600

const lang = (l: string) => (l === 'ar' ? 'ar-JO' : 'en')

/** Every public page in both languages, with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { products, categories } = await getSitemapData()
  const entry = (path: string, opts: { lastModified?: string; priority?: number } = {}) =>
    locales.map((l) => ({
      url: `${SITE_URL}/${l}${path}`,
      lastModified: opts.lastModified,
      priority: opts.priority,
      alternates: { languages: Object.fromEntries(locales.map((x) => [lang(x), `${SITE_URL}/${x}${path}`])) },
    }))
  return [
    ...entry('', { priority: 1 }),
    ...entry('/shop', { priority: 0.9 }),
    ...entry('/categories', { priority: 0.6 }),
    ...entry('/about', { priority: 0.5 }),
    ...entry('/contact', { priority: 0.5 }),
    ...entry('/track', { priority: 0.3 }),
    ...entry('/credits', { priority: 0.1 }),
    ...categories.flatMap((c) => entry(`/shop?category=${encodeURIComponent(c.slug)}`, { priority: 0.7 })),
    ...products.flatMap((p) => entry(`/product/${encodeURIComponent(p.slug)}`, { lastModified: p.updated_at, priority: 0.8 })),
  ]
}
