import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { fmt, getDictionary } from '@/lib/i18n'
import { getCategories, getStoreConfig } from '@/lib/data/catalog'
import { brandName, pageMetadata } from '@/lib/seo'
import { CategoryShowcase } from '@/components/home/sections'
import { EmptyState, OfflineNotice } from '@/components/ui/states'

export async function generateMetadata({ params }: PageProps<'/[locale]/categories'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const dict = getDictionary(locale)
  const settings = (await getStoreConfig())?.settings
  return pageMetadata({ locale, settings, title: dict.shop.categoriesTitle, description: fmt(dict.seo.categoriesDesc, { brand: brandName(settings, locale) }), path: '/categories' })
}

export default async function CategoriesPage({ params }: PageProps<'/[locale]/categories'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const config = await getStoreConfig()
  const categories = config ? await getCategories().catch(() => null) : null
  return (
    <div className="container-x pb-20 pt-10 md:pt-16">
      <header className="mb-12 max-w-2xl">
        <p className="eyebrow mb-3">{dict.nav.categories}</p>
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{dict.shop.categoriesTitle}</h1>
        <p className="mt-4 text-lg text-ink-soft">{dict.shop.categoriesLede}</p>
      </header>
      {!categories ? <OfflineNotice dict={dict} /> : categories.length === 0 ? <EmptyState title={dict.shop.emptyCatalog} />
        : <CategoryShowcase categories={categories} locale={locale} dict={dict} />}
    </div>
  )
}
