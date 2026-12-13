import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { pageMetadata } from '@/lib/seo'
import { ForgotPasswordForm } from '@/components/account/reset-forms'

export async function generateMetadata({ params }: PageProps<'/[locale]/forgot-password'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).account.reset.title, path: '/forgot-password', noindex: true })
}

export default async function Page({ params }: PageProps<'/[locale]/forgot-password'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const r = getDictionary(locale).account.reset
  return (
    <div className="container-x grid min-h-[70dvh] place-items-center py-16">
      <div className="w-full max-w-md">
        <h1 className="mb-2 font-display text-[length:var(--text-display-sm)]">{r.title}</h1>
        <p className="mb-8 text-ink-soft">{r.lede}</p>
        <div className="card p-6 md:p-8"><ForgotPasswordForm /></div>
      </div>
    </div>
  )
}
