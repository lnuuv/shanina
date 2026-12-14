import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getStoreConfig } from '@/lib/data/catalog'
import { displayPhone, formatDate } from '@/lib/format'
import { brandName, excerpt, pageMetadata } from '@/lib/seo'
import { privacyPolicy, PRIVACY_UPDATED } from '@/lib/legal/privacy'
import type { StoreSettings } from '@/lib/types'

/** Fills {brand}, {address}, {email} and {phone} from Settings → Contact. */
function filler(s: StoreSettings | undefined, locale: 'ar' | 'en') {
  const c = s?.contact
  const values: Record<string, string> = {
    brand: brandName(s, locale),
    address: (locale === 'ar' ? c?.address_ar : c?.address_en) || (locale === 'ar' ? 'عمّان، الأردن' : 'Amman, Jordan'),
    // Left-to-right isolates keep the number and address in order inside Arabic text.
    email: c?.email ? `\u2066${c.email}\u2069` : '',
    phone: c?.phone ? `\u2066${displayPhone(c.phone)}\u2069` : '',
  }
  return (t: string) => t.replace(/\{(brand|address|email|phone)\}/g, (_, k: string) => values[k])
}

export async function generateMetadata({ params }: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const settings = (await getStoreConfig())?.settings
  const p = privacyPolicy(locale)
  return pageMetadata({ locale, settings, title: p.title, description: excerpt(filler(settings, locale)(p.lede)), path: '/privacy' })
}

export default async function PrivacyPage({ params }: PageProps<'/[locale]/privacy'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const settings = (await getStoreConfig())?.settings
  const fill = filler(settings, locale)
  const p = privacyPolicy(locale)
  return (
    <article className="container-x pb-20 pt-10 md:pt-16">
      <header className="mb-12 max-w-3xl">
        <h1 className="font-display text-[length:var(--text-display-lg)] leading-[1.02]">{p.title}</h1>
        <p className="mt-4 text-lg text-ink-soft">{fill(p.lede)}</p>
        <p className="mt-4 text-sm text-muted">{p.updated}: <time dateTime={PRIVACY_UPDATED} className="num">{formatDate(PRIVACY_UPDATED, locale, { dateStyle: 'long' })}</time></p>
      </header>
      <div className="max-w-3xl space-y-10">
        {p.sections.map((sec) => (
          <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-title`} className="scroll-mt-[calc(var(--header-h)+16px)]">
            <h2 id={`${sec.id}-title`} className="mb-3 font-display text-2xl">{sec.title}</h2>
            {sec.body?.map((b) => <p key={b} className="mt-3 leading-relaxed text-ink-soft">{fill(b)}</p>)}
            {sec.list && (
              <ul className="mt-3 list-disc space-y-2 ps-6 leading-relaxed text-ink-soft marker:text-brand">
                {sec.list.map((li) => <li key={li}>{fill(li)}</li>)}
              </ul>
            )}
          </section>
        ))}
      </div>
    </article>
  )
}
