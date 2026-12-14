import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getHome, getStoreConfig } from '@/lib/data/catalog'
import { DEFAULT_CURRENCY } from '@/lib/format'
import { businessJsonLd, JsonLd, pageMetadata, websiteJsonLd } from '@/lib/seo'
import { Hero } from '@/components/home/hero/hero'
import { CategoryShowcase, HowItWorks, ProductRail, PromotionStrip, SectionHeading, StoryBlock, Values } from '@/components/home/sections'
import { OfflineNotice } from '@/components/ui/states'

export async function generateMetadata({ params }: PageProps<'/[locale]'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, settings: (await getStoreConfig())?.settings, path: '/' })
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const config = await getStoreConfig()
  const home = config ? await getHome().catch(() => null) : null
  const settings = config?.settings ?? {}
  const currency = settings.currency ?? DEFAULT_CURRENCY
  const cash = !!settings.payment?.cash_enabled

  return (
    <>
      <JsonLd data={businessJsonLd(settings, locale)} />
      <JsonLd data={websiteJsonLd(settings, locale)} />
      <Hero since={settings.brand?.since} cashOnDelivery={cash} />
      <div id="after-hero" />
      {!home ? (
        <div className="container-x py-24"><OfflineNotice dict={dict} /></div>
      ) : (
        <>
          {home.promotions.length > 0 && <div className="pt-16"><PromotionStrip promotions={home.promotions} locale={locale} dict={dict} currency={currency} /></div>}

          {home.categories.length > 0 && (
            <section className="container-x py-20 md:py-28">
              <SectionHeading locale={locale} eyebrow={dict.nav.categories} title={dict.home.categoriesTitle} lede={dict.home.categoriesLede} link={{ href: '/categories', label: dict.actions.seeAll }} />
              <CategoryShowcase categories={home.categories} locale={locale} dict={dict} />
            </section>
          )}

          {home.featured.length > 0 && (
            <section className="container-x pb-24">
              <SectionHeading locale={locale} title={dict.home.featuredTitle} lede={dict.home.featuredLede} link={{ href: '/shop', label: dict.actions.seeAll }} />
              <ProductRail products={home.featured} locale={locale} dict={dict} />
            </section>
          )}

          <StoryBlock settings={settings} locale={locale} dict={dict} />

          {home.best_sellers.length > 0 && (
            <section className="container-x py-24">
              <SectionHeading locale={locale} title={dict.home.bestTitle} lede={dict.home.bestLede} link={{ href: '/shop?sort=best_selling', label: dict.actions.seeAll }} />
              <ProductRail products={home.best_sellers.slice(0, 4)} locale={locale} dict={dict} ranked />
            </section>
          )}

          {home.on_sale.length > 0 && (
            <section className="container-x pb-24">
              <SectionHeading locale={locale} title={dict.home.saleTitle} link={{ href: '/shop', label: dict.actions.seeAll }} />
              <ProductRail products={home.on_sale.slice(0, 4)} locale={locale} dict={dict} />
            </section>
          )}

          {home.featured.length === 0 && home.new_arrivals.length > 0 && (
            <section className="container-x py-24">
              <SectionHeading locale={locale} title={dict.home.newTitle} link={{ href: '/shop?sort=newest', label: dict.actions.seeAll }} />
              <ProductRail products={home.new_arrivals.slice(0, 4)} locale={locale} dict={dict} />
            </section>
          )}

          <section className="container-x py-20">
            <SectionHeading locale={locale} title={dict.home.howTitle} />
            <HowItWorks dict={dict} />
          </section>

          <section className="container-x pb-8 pt-12">
            <SectionHeading locale={locale} title={dict.home.valuesTitle} />
            <Values dict={dict} cash={cash} batches={home.batch_tracking === true} />
          </section>
        </>
      )}
    </>
  )
}
