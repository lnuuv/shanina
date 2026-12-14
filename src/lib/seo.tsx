import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/env'
import { locales, type Locale } from '@/lib/i18n/config'
import type { StoreSettings } from '@/lib/types'
import { cleanLink } from '@/lib/format'

/** Stable ids that tie the JSON-LD entities of every page together (one business, one website). */
export const BUSINESS_ID = `${SITE_URL}/#business`
export const WEBSITE_ID = `${SITE_URL}/#website`
const hreflang = (l: Locale) => (l === 'ar' ? 'ar-JO' : 'en')

export function brandName(s: StoreSettings | undefined, l: Locale) {
  return (l === 'ar' ? s?.brand?.name_ar : s?.brand?.name_en) || (l === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam Dairy')
}

/** Canonical + hreflang alternates for a locale-independent path ("/shop"). */
export function alternates(locale: Locale, path = '') {
  const p = path === '/' ? '' : path
  return {
    canonical: `${SITE_URL}/${locale}${p}`,
    languages: { ...Object.fromEntries(locales.map((l) => [hreflang(l), `${SITE_URL}/${l}${p}`])), 'x-default': `${SITE_URL}/ar${p}` },
  }
}

/** A meta description from longer text: cut at a word boundary near `max` characters, never mid-word. */
export function excerpt(text: string | null | undefined, max = 160) {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t || undefined
  const cut = t.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,،.:;؛-]+$/, '')}…`
}

/** Short descriptions get one factual sentence about how ordering works, so snippets are not a few bare words. */
export function withSuffix(text: string, suffix: string, min = 90) {
  const t = text.trim()
  return t.length >= min ? t : `${t}${/[.!?؟…]$/.test(t) ? '' : '.'} ${suffix}`
}

export function pageMetadata(opts: { locale: Locale; settings?: StoreSettings; title?: string; description?: string; path?: string; image?: string | null; noindex?: boolean }): Metadata {
  const { locale, settings, path = '' } = opts
  const name = brandName(settings, locale)
  const seoTitle = locale === 'ar' ? settings?.seo?.title_ar : settings?.seo?.title_en
  const seoDesc = locale === 'ar' ? settings?.seo?.description_ar : settings?.seo?.description_en
  const title = opts.title ? `${opts.title} — ${name}` : seoTitle || name
  const description = opts.description || seoDesc || ''
  const image = opts.image || `${SITE_URL}/brand/og.png`
  return {
    title,
    description,
    alternates: alternates(locale, path),
    openGraph: {
      type: 'website', siteName: name, title, description, url: `${SITE_URL}/${locale}${path === '/' ? '' : path}`,
      locale: locale === 'ar' ? 'ar_JO' : 'en_US', alternateLocale: locale === 'ar' ? ['en_US'] : ['ar_JO'],
      images: [{ url: image, width: 1200, height: 630, alt: name }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
    // Pages kept out of the index (filters, sign-in, cart…) still pass their links on to crawlers.
    robots: opts.noindex ? { index: false, follow: true } : undefined,
  }
}

/** schema.org business entity built only from configured settings (no invented fields). */
export function businessJsonLd(s: StoreSettings | undefined, locale: Locale) {
  const c = s?.contact
  const sameAs = Object.values(s?.social ?? {}).filter((v): v is string => typeof v === 'string' && v.startsWith('http')).map(cleanLink)
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': s?.brand?.schema_type || 'Store',
    '@id': BUSINESS_ID,
    name: brandName(s, locale),
    alternateName: brandName(s, locale === 'ar' ? 'en' : 'ar'),
    url: `${SITE_URL}/${locale}`,
    logo: `${SITE_URL}/brand/logo.webp`,
    image: `${SITE_URL}/brand/og.png`,
    currenciesAccepted: s?.currency?.code || 'JOD',
  }
  const slogan = locale === 'ar' ? s?.brand?.tagline_ar : s?.brand?.tagline_en
  if (slogan) data.slogan = slogan
  if (s?.brand?.since) data.foundingDate = String(s.brand.since)
  if (c?.phone) data.telephone = c.phone
  if (c?.email) data.email = c.email
  const address = locale === 'ar' ? c?.address_ar : c?.address_en
  if (address) data.address = { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'JO' }
  const lat = Number(c?.map_lat), lng = Number(c?.map_lng)
  if (c?.map_lat != null && c?.map_lng != null && Number.isFinite(lat) && Number.isFinite(lng)) data.geo = { '@type': 'GeoCoordinates', latitude: lat, longitude: lng }
  if (c?.map_url && /^https:\/\//.test(c.map_url)) data.hasMap = c.map_url
  const hours = openingHours(s)
  if (hours.length) data.openingHoursSpecification = hours
  if (sameAs.length) data.sameAs = sameAs
  if (s?.payment?.cash_enabled) data.paymentAccepted = 'Cash'
  return data
}

const SCHEMA_DAYS = { sat: 'Saturday', sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' } as const

/** Opening hours exactly as entered in Settings → Hours; nothing when the store has not entered them. */
function openingHours(s: StoreSettings | undefined) {
  const days = s?.hours?.days ?? {}
  return (Object.keys(SCHEMA_DAYS) as (keyof typeof SCHEMA_DAYS)[]).flatMap((d) => {
    const h = days[d]
    if (!h || h.closed || !/^\d{2}:\d{2}$/.test(h.open ?? '') || !/^\d{2}:\d{2}$/.test(h.close ?? '')) return []
    return [{ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${SCHEMA_DAYS[d]}`, opens: h.open, closes: h.close }]
  })
}

/** The website itself, published by the business (home page only). */
export function websiteJsonLd(s: StoreSettings | undefined, locale: Locale) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: brandName(s, locale),
    alternateName: brandName(s, locale === 'ar' ? 'en' : 'ar'),
    url: `${SITE_URL}/${locale}`,
    inLanguage: hreflang(locale),
    publisher: { '@id': BUSINESS_ID },
  }
}

/** Breadcrumb trail; the last item is the current page. */
export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  }
}

/** Questions and answers that are shown on the page (the markup must mirror visible text). */
export function faqJsonLd(items: { q: string; a: string }[], locale: Locale) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    inLanguage: hreflang(locale),
    mainEntity: items.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  }
}

export function JsonLd({ data }: { data: unknown }) {
  // JSON.stringify output with "<" escaped cannot break out of the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
