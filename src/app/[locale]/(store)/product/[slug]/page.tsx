import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import { href, isLocale, pick } from '@/lib/i18n/config'
import { fmt, getDictionary } from '@/lib/i18n'
import { getProduct, getStoreConfig } from '@/lib/data/catalog'
import { mediaUrl, SITE_URL } from '@/lib/env'
import { brandName, breadcrumbJsonLd, BUSINESS_ID, JsonLd, pageMetadata, withSuffix } from '@/lib/seo'
import { VariantImageProvider } from '@/components/product/variant-image'
import { ProductGallery } from '@/components/product/product-gallery'
import { ProductBuy } from '@/components/product/product-buy'
import { ProductRail, SectionHeading } from '@/components/home/sections'

// Product pages are built the first time someone opens them, then served from cache (refreshed like the catalog).
export function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: PageProps<'/[locale]/product/[slug]'>): Promise<Metadata> {
  const { locale, slug } = await params
  if (!isLocale(locale)) return {}
  const product = await getProduct(decodeURIComponent(slug)).catch(() => null)
  if (!product) return { title: getDictionary(locale).states.notFound, robots: { index: false, follow: true } }
  const settings = (await getStoreConfig())?.settings
  const name = pick(product, 'name', locale)
  const rawSize = pick(product, 'size', locale)
  // The size is added only when the name does not already say it ("Laban cup" + "Cup").
  const size = rawSize && !name.toLowerCase().includes(rawSize.toLowerCase()) ? rawSize : ''
  // Most products have no written description yet: describe the page from its real data instead of
  // repeating the site-wide description on every product.
  const seo = getDictionary(locale).seo
  const brand = brandName(settings, locale)
  const written = pick(product, 'description', locale)
  const description = written
    ? withSuffix(written, fmt(seo.orderSuffix, { brand }))
    : fmt(seo.productDesc, { name, size: size ? ` ${size}` : '', category: pick(product.category, 'name', locale), brand })
  return pageMetadata({
    locale, settings, title: size ? `${name} ${size}` : name,
    description, path: `/product/${product.slug}`, image: mediaUrl(product.image_path),
  })
}

export default async function ProductPage({ params }: PageProps<'/[locale]/product/[slug]'>) {
  const { locale, slug } = await params
  if (!isLocale(locale)) notFound()
  const product = await getProduct(decodeURIComponent(slug)).catch(() => null)
  if (!product) notFound()
  const dict = getDictionary(locale)
  const settings = (await getStoreConfig())?.settings
  const name = pick(product, 'name', locale)
  const description = pick(product, 'description', locale)
  const attr = product.attributes as Record<string, string | undefined>
  const storage = locale === 'ar' ? attr.storage_ar : attr.storage_en
  const size = pick(product, 'size', locale)
  const images = [...new Set([product.image_path, ...(product.gallery ?? []), ...product.variants.map((v) => v.image_path)]
    .filter((x): x is string => !!x))]
  const currency = settings?.currency?.code || 'JOD'
  const url = `${SITE_URL}/${locale}/product/${product.slug}`
  const availability = (inStock: boolean) => `https://schema.org/${product.is_available && inStock ? 'InStock' : 'OutOfStock'}`

  const jsonLd = {
    // No "brand": the store also sells other makers' products and the catalog does not record the maker.
    // The store is the seller of every offer.
    '@context': 'https://schema.org', '@type': 'Product', '@id': `${url}#product`, name, description: description || undefined, sku: product.sku || undefined,
    image: images.length ? images.map((i) => mediaUrl(i)) : [`${SITE_URL}/brand/og.png`], url,
    category: pick(product.category, 'name', locale),
    offers: product.variants.length
      ? { '@type': 'AggregateOffer', priceCurrency: currency, lowPrice: Math.min(...product.variants.map((v) => v.price)).toFixed(3),
          highPrice: Math.max(...product.variants.map((v) => v.price)).toFixed(3), offerCount: product.variants.length,
          availability: availability(product.variants.some((v) => v.in_stock)), url, seller: { '@id': BUSINESS_ID } }
      : { '@type': 'Offer', priceCurrency: currency, price: product.price.toFixed(3), availability: availability(product.stock.in_stock), url,
          seller: { '@id': BUSINESS_ID } },
  }
  const crumbs = breadcrumbJsonLd([
    { name: dict.nav.home, url: `${SITE_URL}/${locale}` },
    { name: dict.nav.shop, url: `${SITE_URL}/${locale}/shop` },
    { name: pick(product.category, 'name', locale), url: `${SITE_URL}/${locale}/shop?category=${product.category.slug}` },
    { name, url },
  ])

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={crumbs} />
      <div className="container-x pb-10 pt-6 md:pt-10">
        <nav aria-label={dict.nav.breadcrumb} className="mb-6 text-sm text-muted">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link className="hover:text-ink" href={href(locale, '/')}>{dict.nav.home}</Link></li>
            <li aria-hidden><ChevronRight size={14} className="rtl:rotate-180" /></li>
            <li><Link className="hover:text-ink" href={href(locale, '/shop')}>{dict.nav.shop}</Link></li>
            <li aria-hidden><ChevronRight size={14} className="rtl:rotate-180" /></li>
            <li><Link className="hover:text-ink" href={href(locale, `/shop?category=${product.category.slug}`)}>{pick(product.category, 'name', locale)}</Link></li>
            <li aria-hidden><ChevronRight size={14} className="rtl:rotate-180" /></li>
            <li aria-current="page" className="text-ink">{name}</li>
          </ol>
        </nav>
        <VariantImageProvider initial={(product.variants.find((v) => v.is_default && v.in_stock) ?? product.variants.find((v) => v.in_stock) ?? product.variants[0])?.image_path ?? null}>
        <div className="grid gap-8 md:grid-cols-2 md:gap-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-16">
          <ProductGallery images={images} visual={product.visual} alt={name} label={dict.product.gallery} />
          <div className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start lg:pt-6">
            <p className="eyebrow mb-4">{pick(product.category, 'name', locale)}{size ? ` · ${size}` : ''}</p>
            <h1 className="font-display text-[length:var(--text-display-md)] leading-[1.05]">{name}</h1>
            {description && <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-ink-soft">{description}</p>}
            <div className="mt-8 border-t border-line pt-8">
              <ProductBuy product={product} />
            </div>
            {(storage || product.sku) && (
              <dl className="mt-10 grid grid-cols-[auto_1fr] gap-x-8 gap-y-3 border-t border-line pt-6 text-sm">
                {storage && <><dt className="text-muted">{dict.product.storage}</dt><dd>{storage}</dd></>}
                <dt className="text-muted">{dict.product.category}</dt><dd>{pick(product.category, 'name', locale)}</dd>
                {product.sku && <><dt className="text-muted">{dict.product.sku}</dt><dd><span className="num ltr inline-block">{product.sku}</span></dd></>}
              </dl>
            )}
          </div>
        </div>
        </VariantImageProvider>
      </div>
      {product.related.length > 0 && (
        <section className="container-x py-20">
          <SectionHeading locale={locale} title={dict.product.related} link={{ href: `/shop?category=${product.category.slug}`, label: dict.actions.seeAll }} />
          <ProductRail products={product.related} locale={locale} dict={dict} />
        </section>
      )}
    </>
  )
}
