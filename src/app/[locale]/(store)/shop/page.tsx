import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChevronRight, PackageOpen } from 'lucide-react'
import { href, isLocale, pick } from '@/lib/i18n/config'
import { fmt, getDictionary, plural } from '@/lib/i18n'
import { getCategories, getProducts, getStoreConfig } from '@/lib/data/catalog'
import { brandName, breadcrumbJsonLd, JsonLd, pageMetadata, withSuffix } from '@/lib/seo'
import { SITE_URL } from '@/lib/env'
import { ProductCard } from '@/components/product/product-card'
import { ShopFilters } from '@/components/shop/shop-filters'
import { EmptyState, OfflineNotice } from '@/components/ui/states'

const PER_PAGE = 12
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined

export async function generateMetadata({ params, searchParams }: PageProps<'/[locale]/shop'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const sp = await searchParams
  const dict = getDictionary(locale)
  const categories = await getCategories().catch(() => [])
  const cat = categories.find((c) => c.slug === one(sp.category))
  const settings = (await getStoreConfig())?.settings
  // Search, sorting, paging and price filters (and unknown categories) are variations of an indexed list.
  const filtered = Object.keys(sp).some((k) => k !== 'category') || (sp.category !== undefined && !cat)
  const catName = cat ? pick(cat, 'name', locale) : ''
  const brand = brandName(settings, locale)
  return pageMetadata({
    locale, settings,
    title: cat ? catName : dict.shop.title,
    description: cat
      ? withSuffix(pick(cat, 'description', locale) || fmt(dict.seo.categoryDesc, { category: catName, brand }), fmt(dict.seo.orderSuffix, { brand }))
      : fmt(dict.seo.shopDesc, { brand }),
    path: cat ? `/shop?category=${encodeURIComponent(cat.slug)}` : '/shop',
    noindex: filtered,
  })
}

export default async function ShopPage({ params, searchParams }: PageProps<'/[locale]/shop'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const sp = await searchParams
  const dict = getDictionary(locale)
  const page = Math.max(1, Number(one(sp.page)) || 1)
  const [categories, result] = await Promise.all([
    getCategories().catch(() => []),
    getProducts({
      q: one(sp.q), category: one(sp.category), availability: one(sp.availability), price_min: one(sp.price_min),
      price_max: one(sp.price_max), sort: one(sp.sort), limit: PER_PAGE, offset: (page - 1) * PER_PAGE,
    }).catch(() => null),
  ])
  const active = categories.find((c) => c.slug === one(sp.category))
  const pages = result ? Math.max(1, Math.ceil(result.total / PER_PAGE)) : 1
  const pageHref = (n: number) => {
    const next = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (v && k !== 'page' && k !== 'focus' ? [[k, one(v)!]] : [])))
    if (n > 1) next.set('page', String(n))
    return href(locale, `/shop${next.toString() ? `?${next}` : ''}`)
  }

  const crumbs = active && breadcrumbJsonLd([
    { name: dict.nav.home, url: `${SITE_URL}/${locale}` },
    { name: dict.nav.shop, url: `${SITE_URL}/${locale}/shop` },
    { name: pick(active, 'name', locale), url: `${SITE_URL}/${locale}/shop?category=${encodeURIComponent(active.slug)}` },
  ])

  return (
    <div className="container-x pb-12 pt-10 md:pt-16">
      {crumbs && <JsonLd data={crumbs} />}
      <header className="mb-10 max-w-3xl">
        {active ? (
          <nav aria-label={dict.nav.breadcrumb} className="mb-3 text-sm text-muted">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li><Link className="hover:text-ink" href={href(locale, '/')}>{dict.nav.home}</Link></li>
              <li aria-hidden><ChevronRight size={14} className="rtl:rotate-180" /></li>
              <li><Link className="hover:text-ink" href={href(locale, '/shop')}>{dict.nav.shop}</Link></li>
              <li aria-hidden><ChevronRight size={14} className="rtl:rotate-180" /></li>
              <li aria-current="page" className="text-ink">{pick(active, 'name', locale)}</li>
            </ol>
          </nav>
        ) : <p className="eyebrow mb-3">{dict.nav.shop}</p>}
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{active ? pick(active, 'name', locale) : dict.shop.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{active ? pick(active, 'description', locale) || dict.shop.lede : dict.shop.lede}</p>
      </header>

      {!result ? (
        <OfflineNotice dict={dict} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="min-w-0 lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
            <ShopFilters categories={categories} autoFocus={one(sp.focus) === 'search'} />
          </aside>
          <section aria-live="polite" aria-busy="false" className="min-w-0">
            <p className="mb-6 text-sm text-muted">{plural(locale, dict.shop.results, result.total)}</p>
            {result.items.length === 0 ? (
              <EmptyState icon={PackageOpen} title={result.total === 0 && !Object.keys(sp).length ? dict.shop.emptyCatalog : dict.shop.noResults}
                hint={Object.keys(sp).length ? dict.shop.noResultsHint : undefined}
                action={Object.keys(sp).length ? { href: href(locale, '/shop'), label: dict.actions.resetFilters } : undefined} />
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-5 md:grid-cols-3 xl:grid-cols-4">
                {result.items.map((p, i) => <li key={p.id}><ProductCard product={p} locale={locale} dict={dict} priority={i < 3} /></li>)}
              </ul>
            )}
            {pages > 1 && (
              <nav aria-label={dict.shop.pagination} className="mt-14 flex flex-wrap items-center justify-center gap-2">
                {page > 1 && <Link href={pageHref(page - 1)} className="btn btn-secondary btn-sm" rel="prev">{dict.shop.prev}</Link>}
                {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                  <Link key={n} href={pageHref(n)} aria-current={n === page ? 'page' : undefined} className="chip num min-w-10 justify-center" aria-label={fmt(dict.shop.page, { n })}>{n}</Link>
                ))}
                {page < pages && <Link href={pageHref(page + 1)} className="btn btn-secondary btn-sm" rel="next">{dict.shop.next}</Link>}
              </nav>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
