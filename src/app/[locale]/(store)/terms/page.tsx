import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FilePenLine } from 'lucide-react'
import { isLocale } from '@/lib/i18n/config'
import { getStoreConfig } from '@/lib/data/catalog'
import { excerpt, pageMetadata } from '@/lib/seo'
import { legalFiller } from '@/lib/legal/fill'
import { termsOfUse, TERMS_DRAFT, TERMS_UPDATED } from '@/lib/legal/terms'
import { PolicyArticle } from '@/components/legal/policy-article'

export async function generateMetadata({ params }: PageProps<'/[locale]/terms'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const settings = (await getStoreConfig())?.settings
  const t = termsOfUse(locale)
  // A draft stays out of search engines until the store approves it.
  return pageMetadata({ locale, settings, title: t.title, description: excerpt(legalFiller(settings, locale)(t.lede)), path: '/terms', noindex: TERMS_DRAFT })
}

export default async function TermsPage({ params }: PageProps<'/[locale]/terms'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const fill = legalFiller((await getStoreConfig())?.settings, locale)
  const t = termsOfUse(locale)
  return (
    <PolicyArticle policy={t} updated={TERMS_UPDATED} locale={locale} fill={fill} notice={TERMS_DRAFT && (
      <div role="note" className="mt-8 flex gap-3 rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft p-4 text-warning">
        <FilePenLine size={20} aria-hidden className="mt-0.5 shrink-0" />
        <div><p className="font-semibold">{t.draft.title}</p><p className="mt-1 text-sm leading-relaxed">{t.draft.body}</p></div>
      </div>
    )} />
  )
}
