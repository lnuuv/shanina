import { SITE_URL } from '@/lib/env'
import { getCategories, getStoreConfig } from '@/lib/data/catalog'
import { brandName } from '@/lib/seo'
import { TERMS_DRAFT } from '@/lib/legal/terms'

// Rebuilt at most once an hour from the same settings and catalogue the site shows.
export const revalidate = 3600

/**
 * /llms.txt — an optional plain-text summary for AI assistants (llmstxt.org). It is not a ranking signal for any
 * search engine; it only restates, from live data, facts that are already published on the site.
 */
export async function GET() {
  const [config, categories] = await Promise.all([getStoreConfig(), getCategories().catch(() => [])])
  const s = config?.settings
  const c = s?.contact
  const pickupOnly = (config?.order_types ?? []).length > 0 && config!.order_types.every((t) => !t.needs_address)
  const lines = [
    `# ${brandName(s, 'en')} (${brandName(s, 'ar')})`,
    '',
    `> ${[s?.brand?.tagline_en, 'Online store of a dairy and grocery shop in Jordan.'].filter(Boolean).join('. ')} The site is in Arabic (default) and English.`,
    '',
    '## Ordering',
    pickupOnly ? '- Orders are placed online and collected from the store (no delivery at the moment).' : '- Orders are placed online.',
    s?.payment?.cash_enabled && !s.payment.online_enabled ? '- Payment: cash on collection.' : '',
    `- Track an order: ${SITE_URL}/en/track`,
    '',
    '## Main pages',
    `- [Shop (all products)](${SITE_URL}/en/shop) · [Arabic](${SITE_URL}/ar/shop)`,
    `- [Categories](${SITE_URL}/en/categories) · [Arabic](${SITE_URL}/ar/categories)`,
    `- [About us](${SITE_URL}/en/about) · [Arabic](${SITE_URL}/ar/about)`,
    `- [Contact and common questions](${SITE_URL}/en/contact) · [Arabic](${SITE_URL}/ar/contact)`,
    `- [Privacy policy](${SITE_URL}/en/privacy) · [Arabic](${SITE_URL}/ar/privacy)`,
    TERMS_DRAFT ? '' : `- [Terms of use](${SITE_URL}/en/terms) · [Arabic](${SITE_URL}/ar/terms)`,
    '',
    ...(categories.length ? ['## Product categories', ...categories.map((cat) =>
      `- [${cat.name_en || cat.name_ar}${cat.name_ar && cat.name_en ? ` (${cat.name_ar})` : ''}](${SITE_URL}/en/shop?category=${encodeURIComponent(cat.slug)})`), ''] : []),
    '## Contact',
    c?.address_en ? `- Address: ${c.address_en}` : '',
    c?.phone ? `- Phone: ${c.phone}` : '',
    c?.email ? `- Email: ${c.email}` : '',
    c?.map_url ? `- Map: ${c.map_url}` : '',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
  ]
  const body = lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n').trim() + '\n'
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
