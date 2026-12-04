import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { pageMetadata } from '@/lib/seo'
import { getStoreConfig } from '@/lib/data/catalog'
import { TrackForm } from '@/components/orders/track-form'

export async function generateMetadata({ params }: PageProps<'/[locale]/track'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const dict = getDictionary(locale)
  return pageMetadata({ locale, settings: (await getStoreConfig())?.settings, title: dict.track.title, description: dict.track.lede, path: '/track' })
}

export default async function TrackPage({ params, searchParams }: PageProps<'/[locale]/track'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const ref = (await searchParams).ref
  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      <header className="mb-10 max-w-2xl">
        <p className="eyebrow mb-3">{dict.nav.track}</p>
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{dict.track.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{dict.track.lede}</p>
      </header>
      <TrackForm initialRef={typeof ref === 'string' ? ref.slice(0, 40) : ''} />
    </div>
  )
}
