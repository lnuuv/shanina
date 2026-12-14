import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getStoreConfig } from '@/lib/data/catalog'
import { excerpt, pageMetadata } from '@/lib/seo'
import { legalFiller } from '@/lib/legal/fill'
import { privacyPolicy, PRIVACY_UPDATED } from '@/lib/legal/privacy'
import { PolicyArticle } from '@/components/legal/policy-article'

export async function generateMetadata({ params }: PageProps<'/[locale]/privacy'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const settings = (await getStoreConfig())?.settings
  const p = privacyPolicy(locale)
  return pageMetadata({ locale, settings, title: p.title, description: excerpt(legalFiller(settings, locale)(p.lede)), path: '/privacy' })
}

export default async function PrivacyPage({ params }: PageProps<'/[locale]/privacy'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const fill = legalFiller((await getStoreConfig())?.settings, locale)
  return <PolicyArticle policy={privacyPolicy(locale)} updated={PRIVACY_UPDATED} locale={locale} fill={fill} />
}
