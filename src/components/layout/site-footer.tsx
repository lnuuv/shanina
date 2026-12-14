import Image from 'next/image'
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import type { Dictionary } from '@/lib/i18n'
import { href, pick, type Locale } from '@/lib/i18n/config'
import type { Category, StoreSettings } from '@/lib/types'
import { cleanLink, displayPhone, telHref, whatsappHref } from '@/lib/format'
import { brandName } from '@/lib/seo'
import { mapLocation } from '@/lib/maps'
import { NewsletterForm } from './newsletter-form'

const SOCIAL_LABELS: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X' }

export function SiteFooter({ locale, dict, settings, categories }: { locale: Locale; dict: Dictionary; settings: StoreSettings; categories: Category[] }) {
  const c = settings.contact
  const place = mapLocation(c, locale)
  const social = Object.entries(settings.social ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].startsWith('http')).map(([k, v]) => [k, cleanLink(v)] as const)
  const year = new Date().getFullYear()
  const name = brandName(settings, locale)
  return (
    <footer className="relative mt-24 overflow-hidden bg-green-950 text-cream-100 dark:bg-[#040c07]">
      {/* pasture horizon line */}
      <svg aria-hidden viewBox="0 0 1440 80" preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-10 w-full text-bg"><path d="M0 0h1440v28c-180 30-360 44-540 34S540 20 360 24 120 52 0 44z" fill="currentColor" /></svg>
      <div className="container-x relative grid grid-cols-[minmax(0,1fr)] gap-12 pb-28 pt-24 md:pb-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Image src="/brand/logo-256.webp" alt={name} width={72} height={72} className="rounded-full" />
            <div>
              <p aria-hidden className="font-display text-2xl">{name}</p>
              <p className="text-sm text-cream-100/70">{locale === 'ar' ? settings.brand?.tagline_ar || dict.footer.tagline : settings.brand?.tagline_en || dict.footer.tagline}</p>
            </div>
          </div>
          <div className="space-y-3">
            <p className="font-display text-lg">{dict.home.newsletterTitle}</p>
            <p className="max-w-sm text-sm text-cream-100/70">{dict.home.newsletterLede}</p>
            <NewsletterForm tone="inverse" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 [&>*]:min-w-0">
          <div>
            <h2 className="eyebrow !text-honey-500">{dict.footer.shop}</h2>
            <ul className="mt-4 space-y-2.5 text-[0.95rem] text-cream-100/80">
              <li><Link className="link-underline" href={href(locale, '/shop')}>{dict.shop.all}</Link></li>
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}><Link className="link-underline" href={href(locale, `/shop?category=${cat.slug}`)}>{pick(cat, 'name', locale)}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="eyebrow !text-honey-500">{dict.footer.help}</h2>
            <ul className="mt-4 space-y-2.5 text-[0.95rem] text-cream-100/80">
              <li><Link className="link-underline" href={href(locale, '/track')}>{dict.nav.track}</Link></li>
              <li><Link className="link-underline" href={href(locale, '/contact')}>{dict.nav.contact}</Link></li>
              <li><Link className="link-underline" href={href(locale, '/account')}>{dict.nav.account}</Link></li>
              <li><Link className="link-underline" href={href(locale, '/cart')}>{dict.nav.cart}</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="eyebrow !text-honey-500">{dict.footer.company}</h2>
            <ul className="mt-4 space-y-2.5 text-[0.95rem] text-cream-100/80">
              <li><Link className="link-underline" href={href(locale, '/about')}>{dict.nav.about}</Link></li>
              <li><Link className="link-underline" href={href(locale, '/privacy')}>{dict.nav.privacy}</Link></li>
              <li><Link className="link-underline" href={href(locale, '/terms')}>{dict.nav.terms}</Link></li>
              {c?.phone && <li><a className="link-underline ltr inline-block" href={telHref(c.phone)}>{displayPhone(c.phone)}</a></li>}
              {c?.whatsapp && <li><a className="link-underline" href={whatsappHref(c.whatsapp)} target="_blank" rel="noopener noreferrer">{dict.contact.whatsapp}</a></li>}
              {c?.email && <li><a className="link-underline break-all" href={`mailto:${c.email}`}>{c.email}</a></li>}
              <li className="text-cream-100/70">{place.address}</li>
              <li><a className="link-underline inline-flex items-center gap-1.5" href={place.url} target="_blank" rel="noopener noreferrer"><MapPin size={14} aria-hidden />{dict.about.openInMaps}</a></li>
            </ul>
            {social.length > 0 && (
              <div className="mt-6">
                <h2 className="eyebrow !text-honey-500">{dict.footer.social}</h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {social.map(([k, v]) => <li key={k}><a href={v} target="_blank" rel="noopener noreferrer" className="chip !border-white/20 !text-cream-100/85 hover:!border-white">{SOCIAL_LABELS[k] ?? k}</a></li>)}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col items-start justify-between gap-2 py-6 pb-[calc(var(--bottom-nav-h)+1.5rem)] text-xs text-cream-100/60 sm:flex-row sm:items-center lg:pb-6">
          <p>© {year} {name}. {dict.footer.rights}</p>
          {settings.payment?.cash_enabled && <p>{dict.footer.payment}</p>}
        </div>
      </div>
    </footer>
  )
}
