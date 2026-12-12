import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ShieldX } from 'lucide-react'
import { isLocale } from '@/lib/i18n/config'
import { getAdminDictionary } from '@/lib/i18n/admin'
import { getAdminSession } from '@/lib/admin/session'
import { getStoreConfig } from '@/lib/data/catalog'
import { DEFAULT_CURRENCY } from '@/lib/format'
import { AdminProvider } from '@/components/admin/provider'
import { AdminShell } from '@/components/admin/shell'

export const metadata: Metadata = { title: 'Dashboard — Marj Alhamam', robots: { index: false, follow: false } }

export default async function AdminLayout({ children, params }: LayoutProps<'/[locale]/admin'>) {
  const { locale } = await params
  if (!isLocale(locale)) notFound()
  const d = getAdminDictionary(locale)
  const session = await getAdminSession()
  if (!session) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/admin`)}`)
  if (!session.can.team) {
    return (
      <main className="grid min-h-dvh place-items-center p-6 text-center">
        <div className="max-w-sm">
          <ShieldX size={40} className="mx-auto text-muted" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold">{d.noAccess.title}</h1>
          <p className="mt-2 text-ink-soft">{d.noAccess.body}</p>
          <Link href={`/${locale}`} className="btn btn-secondary mt-6">{d.viewStore}</Link>
        </div>
      </main>
    )
  }
  const currency = (await getStoreConfig())?.settings.currency ?? DEFAULT_CURRENCY
  return (
    <AdminProvider value={{ locale, d, can: session.can, currency, userId: session.userId }}>
      <AdminShell name={session.fullName ?? ''} email={session.email} roles={session.roles}>{children}</AdminShell>
    </AdminProvider>
  )
}
