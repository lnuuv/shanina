import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { getUser } from '@/lib/supabase/server'
import { pageMetadata } from '@/lib/seo'
import { NewPasswordForm } from '@/components/account/reset-forms'

export async function generateMetadata({ params }: PageProps<'/[locale]/reset-password'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).account.reset.newTitle, path: '/reset-password', noindex: true })
}

/** Reached from the emailed reset link: /api/auth/callback has already signed the customer in. */
export default async function Page({ params }: PageProps<'/[locale]/reset-password'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const r = getDictionary(locale).account.reset
  const user = await getUser().catch(() => null)
  return (
    <div className="container-x grid min-h-[70dvh] place-items-center py-16">
      <div className="w-full max-w-md">
        <h1 className="mb-2 font-display text-[length:var(--text-display-sm)]">{r.newTitle}</h1>
        <p className="mb-8 text-ink-soft">{user ? r.newLede : r.expired}</p>
        <div className="card p-6 md:p-8">
          {user ? <NewPasswordForm /> : <Link href={href(locale, '/forgot-password')} className="btn btn-primary btn-lg w-full">{r.requestNew}</Link>}
        </div>
      </div>
    </div>
  )
}
