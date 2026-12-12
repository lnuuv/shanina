import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getUser } from '@/lib/supabase/server'
import { pageMetadata } from '@/lib/seo'
import { AuthForm } from '@/components/account/auth-form'

export async function generateMetadata({ params }: PageProps<'/[locale]/register'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  const a = getDictionary(locale).account
  return pageMetadata({ locale, title: a.signUp, path: '/register', noindex: true })
}

export default async function Page({ params, searchParams }: PageProps<'/[locale]/register'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const next = (await searchParams).next
  const nextPath = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : undefined
  if (await getUser().catch(() => null)) redirect(nextPath ?? `/${locale}/account`)
  return (
    <div className="container-x grid min-h-[70dvh] place-items-center py-16">
      <div className="w-full max-w-md">
        <h1 className="mb-2 font-display text-[length:var(--text-display-sm)]">{dict.account.signUp}</h1>
        <p className="mb-8 text-ink-soft">{nextPath?.includes('/checkout') ? dict.account.checkoutNote : dict.account.guestNote}</p>
        <div className="card p-6 md:p-8"><AuthForm mode="register" next={nextPath} /></div>
      </div>
    </div>
  )
}
