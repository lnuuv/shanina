import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AtSign, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getStoreConfig } from '@/lib/data/catalog'
import { cleanLink, displayPhone, telHref, whatsappHref } from '@/lib/format'
import { businessJsonLd, JsonLd, pageMetadata } from '@/lib/seo'

export async function generateMetadata({ params }: PageProps<'/[locale]/contact'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const dict = getDictionary(locale)
  return pageMetadata({ locale, settings: (await getStoreConfig())?.settings, title: dict.contact.title, description: dict.contact.lede, path: '/contact' })
}

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const

function instagramHandle(url: string) {
  const name = /instagram\.com\/([^/?#]+)/.exec(url)?.[1]
  return name ? `@${name}` : 'Instagram'
}

/** Every channel shown here comes from Settings → Contact; nothing is shown that the store has not entered. */
export default async function ContactPage({ params }: PageProps<'/[locale]/contact'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const s = (await getStoreConfig())?.settings ?? {}
  const c = s.contact
  const address = locale === 'ar' ? c?.address_ar : c?.address_en
  const days = s.hours?.days
  const instagram = typeof s.social?.instagram === 'string' && s.social.instagram.startsWith('https://') ? cleanLink(s.social.instagram) : null
  const channels = [
    c?.whatsapp && { icon: MessageCircle, label: dict.contact.whatsapp, value: displayPhone(c.whatsapp), href: whatsappHref(c.whatsapp), ltr: true },
    c?.phone && { icon: Phone, label: dict.contact.phone, value: displayPhone(c.phone), href: telHref(c.phone), ltr: true },
    instagram && { icon: AtSign, label: dict.contact.instagram, value: instagramHandle(instagram), href: instagram, ltr: true },
    c?.email && { icon: Mail, label: dict.contact.email, value: c.email, href: `mailto:${c.email}`, ltr: true },
    address && { icon: MapPin, label: dict.contact.address, value: address, href: c?.map_url || undefined, ltr: false },
  ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href?: string; ltr: boolean }[]

  return (
    <div className="container-x pb-20 pt-10 md:pt-16">
      <JsonLd data={businessJsonLd(s, locale)} />
      <header className="mb-14 max-w-2xl">
        <p className="eyebrow mb-3">{dict.nav.contact}</p>
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{dict.contact.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{dict.contact.lede}</p>
      </header>
      <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr]">
        <div>
          {channels.length === 0 ? (
            <p className="rounded-[var(--radius-xl)] border border-dashed border-line-strong p-8 text-ink-soft">{dict.contact.notSet}</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {channels.map(({ icon: Icon, label, value, href: h, ltr }) => (
                <li key={label}>
                  <a href={h} target={h?.startsWith('http') ? '_blank' : undefined} rel={h?.startsWith('http') ? 'noopener noreferrer' : undefined}
                    className="card group flex h-full flex-col gap-6 p-6 transition hover:border-line-strong">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-brand-soft text-brand"><Icon size={20} aria-hidden /></span>
                    <span><span className="block text-sm text-muted">{label}</span>
                      <span className={`mt-1 block break-all text-lg font-semibold ${ltr ? 'num ltr inline-block' : ''}`}>{value}</span></span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside className="space-y-6">
          {days && Object.keys(days).length > 0 && (
            <div className="card p-6">
              <h2 className="mb-4 flex items-center gap-2 font-display text-xl"><Clock size={18} aria-hidden /> {dict.contact.hours}</h2>
              <dl className="divide-y divide-line text-sm">
                {DAYS.filter((d) => days[d]).map((d) => (
                  <div key={d} className="flex justify-between py-2.5">
                    <dt>{dict.contact.days[d]}</dt>
                    <dd className="num">{days[d]?.closed ? dict.contact.closedDay : <span className="ltr inline-block">{days[d]?.open}–{days[d]?.close}</span>}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div className="card bg-surface-2 p-6">
            <h2 className="font-display text-xl">{dict.contact.orderHelp}</h2>
            <Link href={href(locale, '/track')} className="btn btn-primary mt-4">{dict.contact.orderHelpCta}</Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
