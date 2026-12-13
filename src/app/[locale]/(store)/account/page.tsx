import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { LayoutDashboard, LogOut, Package } from 'lucide-react'
import { href, isLocale, pick } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/server'
import { DEFAULT_CURRENCY, formatDate, formatMoney } from '@/lib/format'
import { pageMetadata } from '@/lib/seo'
import { signOut } from '@/app/actions/auth'
import { EmptyState } from '@/components/ui/states'
import { ProfileForm } from '@/components/account/profile-form'

type MyOrder = { reference: string; created_at: string; status: string; status_name_en: string; status_name_ar: string; total: number; currency: string; items: number }

export async function generateMetadata({ params }: PageProps<'/[locale]/account'>): Promise<Metadata> {
  const { locale } = await params
  if (!isLocale(locale)) return {}
  return pageMetadata({ locale, title: getDictionary(locale).account.title, path: '/account', noindex: true })
}

export default async function AccountPage({ params, searchParams }: PageProps<'/[locale]/account'>) {
  const { locale } = await params
  const passwordChanged = (await searchParams).password === 'changed'
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/account`)}`)
  const [{ data: orders }, { data: team }, { data: prof }] = await Promise.all([
    supabase.rpc('my_orders'), supabase.rpc('is_team'),
    supabase.from('profiles').select('full_name, phone, governorate, area, street').eq('id', user.id).maybeSingle(),
  ])
  const list = (orders ?? []) as MyOrder[]
  const meta = user.user_metadata as { full_name?: string; phone?: string; governorate?: string; area?: string; street?: string } | undefined
  const fullName = prof?.full_name || meta?.full_name || ''
  const phone = prof?.phone || meta?.phone || ''
  const name = fullName || user.email

  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      {passwordChanged && <p role="status" className="mb-8 rounded-[var(--radius-md)] bg-success-soft p-3 text-sm text-success">{dict.account.reset.done}</p>}
      <header className="mb-12 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow mb-3">{dict.account.title}</p>
          <h1 className="font-display text-[length:var(--text-display-md)] leading-[1.05]">{name}</h1>
          {fullName && <p className="mt-2 text-muted" dir="ltr">{user.email}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          {team && <Link href={href(locale, '/admin')} className="btn btn-secondary"><LayoutDashboard size={17} aria-hidden /> {dict.account.teamArea}</Link>}
          <form action={signOut}><input type="hidden" name="locale" value={locale} />
            <button className="btn btn-ghost"><LogOut size={17} aria-hidden className="rtl:rotate-180" /> {dict.account.signOut}</button></form>
        </div>
      </header>
      <section aria-labelledby="profile-h" className="mb-14">
        <h2 id="profile-h" className="font-display text-2xl">{dict.account.profile}</h2>
        <p className="mb-5 mt-1 text-sm text-muted">{dict.account.profileLede}</p>
        <ProfileForm name={fullName} phone={phone} governorate={prof?.governorate || meta?.governorate} area={prof?.area || meta?.area} street={prof?.street || meta?.street} />
      </section>
      <section aria-labelledby="orders-h">
        <h2 id="orders-h" className="mb-6 font-display text-2xl">{dict.account.orders}</h2>
        {list.length === 0 ? (
          <EmptyState icon={Package} title={dict.account.noOrders} action={{ href: href(locale, '/shop'), label: dict.actions.shopNow }} />
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-start text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr><th className="p-4 text-start font-medium">{dict.account.order}</th><th className="p-4 text-start font-medium max-sm:hidden">{dict.account.date}</th>
                  <th className="p-4 text-start font-medium">{dict.account.status}</th><th className="p-4 text-end font-medium">{dict.account.total}</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((o) => (
                  <tr key={o.reference} className="transition hover:bg-surface-2/60">
                    <td className="p-4"><Link href={href(locale, `/account/orders/${o.reference}`)} className="num ltr font-semibold underline-offset-4 hover:underline">{o.reference}</Link></td>
                    <td className="num p-4 text-muted max-sm:hidden">{formatDate(o.created_at, locale)}</td>
                    <td className="p-4"><span className="badge bg-surface-2">{pick(o, 'status_name', locale)}</span></td>
                    <td className="num p-4 text-end font-semibold">{formatMoney(o.total, locale, { ...DEFAULT_CURRENCY, code: o.currency })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
