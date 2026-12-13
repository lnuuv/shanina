import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/env'
import { locales, type Locale } from '@/lib/i18n/config'
import type { StoreSettings } from '@/lib/types'
import { cleanLink } from '@/lib/format'

export function brandName(s: StoreSettings | undefined, l: Locale) {
  return (l === 'ar' ? s?.brand?.name_ar : s?.brand?.name_en) || (l === 'ar' ? 'ألبان مرج الحمام' : 'Marj Alhamam Dairy')
}

/** Canonical + hreflang alternates for a locale-independent path ("/shop"). */
export function alternates(locale: Locale, path = '') {
  const p = path === '/' ? '' : path
  return {
    canonical: `${SITE_URL}/${locale}${p}`,
    languages: { ...Object.fromEntries(locales.map((l) => [l === 'ar' ? 'ar-JO' : 'en', `${SITE_URL}/${l}${p}`])), 'x-default': `${SITE_URL}/ar${p}` },
  }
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
    robots: opts.noindex ? { index: false, follow: false } : undefined,
  }
}

/** schema.org business entity built only from configured settings (no invented fields). */
export function businessJsonLd(s: StoreSettings | undefined, locale: Locale) {
  const c = s?.contact
  const sameAs = Object.values(s?.social ?? {}).filter((v): v is string => typeof v === 'string' && v.startsWith('http')).map(cleanLink)
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': s?.brand?.schema_type || 'Store',
    '@id': `${SITE_URL}/#business`,
    name: brandName(s, locale),
    alternateName: brandName(s, locale === 'ar' ? 'en' : 'ar'),
    url: `${SITE_URL}/${locale}`,
    logo: `${SITE_URL}/brand/logo.webp`,
    image: `${SITE_URL}/brand/og.png`,
    currenciesAccepted: s?.currency?.code || 'JOD',
  }
  if (s?.brand?.since) data.foundingDate = String(s.brand.since)
  if (c?.phone) data.telephone = c.phone
  if (c?.email) data.email = c.email
  const address = locale === 'ar' ? c?.address_ar : c?.address_en
  if (address) data.address = { '@type': 'PostalAddress', streetAddress: address, addressCountry: 'JO' }
  if (sameAs.length) data.sameAs = sameAs
  if (s?.payment?.cash_enabled) data.paymentAccepted = 'Cash'
  return data
}

export function JsonLd({ data }: { data: unknown }) {
  // JSON.stringify output with "<" escaped cannot break out of the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
