import { ExternalLink } from 'lucide-react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getStoreConfig } from '@/lib/data/catalog'
import { brandName, pageMetadata } from '@/lib/seo'
import { Reveal } from '@/components/ui/reveal'
import { GlassReveal21st } from '@/components/ui/liquid-glass-logo-reveal'
import { LocationMap } from '@/components/ui/expand-map'
import { googleMapsUrl } from '@/lib/maps'

export async function generateMetadata({ params }: PageProps<'/[locale]/about'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const s = (await getStoreConfig())?.settings
  const story = s?.story
  return pageMetadata({ locale, settings: s, title: getDictionary(locale).about.eyebrow, description: (locale === 'ar' ? story?.body_ar : story?.body_en)?.slice(0, 160), path: '/about' })
}

/** Our story: only text the business has entered in Settings → Story, plus verifiable facts. */
export default async function AboutPage({ params }: PageProps<'/[locale]/about'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const s = (await getStoreConfig())?.settings ?? {}
  const story = s.story
  const since = s.brand?.since
  const name = brandName(s, locale)
  const c = s.contact
  const mapName = c?.map_name?.trim() || name
  const address = (locale === 'ar' ? c?.address_ar || c?.address_en : c?.address_en || c?.address_ar) || ''
  const mapLink = googleMapsUrl(c)
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="container-x grid items-center gap-12 pb-20 pt-12 md:grid-cols-[1.2fr_1fr] md:pb-28 md:pt-20">
          <Reveal>
            <p className="eyebrow mb-5">{dict.about.eyebrow}</p>
            <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{(locale === 'ar' ? story?.title_ar : story?.title_en) || name}</h1>
            {story && <p className="mt-8 max-w-[60ch] text-lg leading-relaxed text-ink-soft md:text-xl">{locale === 'ar' ? story.body_ar : story.body_en}</p>}
            <Link href={href(locale, '/shop')} className="btn btn-primary btn-lg mt-10">{dict.actions.shopNow}</Link>
          </Reveal>
          <Reveal delay={0.05} className="relative mx-auto aspect-square w-full max-w-[440px]">
            <div aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_45%,var(--brand-soft),transparent_68%)]" />
            <div className="absolute inset-[12%] rounded-full shadow-[0_40px_80px_-40px_rgb(var(--shadow-color)/0.6)]">
              <GlassReveal21st label={name} className="h-full w-full rounded-full" />
            </div>
            {since && <span className="num absolute -bottom-2 end-4 rounded-full bg-ink px-5 py-2 font-display text-lg text-bg">{dict.about.since} {since}</span>}
          </Reveal>
        </div>
      </section>
      <section className="border-t border-line bg-surface-2/50 py-20">
        <div className="container-x">
          <h2 className="mb-10 font-display text-3xl">{dict.about.factsTitle}</h2>
          <dl className="grid gap-px overflow-hidden rounded-[var(--radius-xl)] border border-line bg-line sm:grid-cols-3">
            <Fact label={dict.about.name} value={name} />
            {since && <Fact label={dict.about.founded} value={String(since)} num />}
            {s.payment?.cash_enabled && <Fact label={dict.about.ordering} value={dict.about.orderingValue} />}
          </dl>
          {mapLink && (
            <Reveal className="mt-14">
              <h2 className="mb-6 font-display text-3xl">{dict.about.findUs}</h2>
              <div className="flex flex-col items-start gap-10">
                <LocationMap location={mapName} coordinates={address || mapName} badge={dict.about.mapBadge} hint={dict.about.mapHint} />
                <a href={mapLink} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                  <ExternalLink size={15} aria-hidden />{dict.about.openInMaps}
                </a>
              </div>
            </Reveal>
          )}
        </div>
      </section>
    </>
  )
}

function Fact({ label, value, num }: { label: string; value: string; num?: boolean }) {
  return (
    <div className="bg-bg p-8">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`mt-3 font-display text-3xl ${num ? 'num' : ''}`}>{value}</dd>
    </div>
  )
}
