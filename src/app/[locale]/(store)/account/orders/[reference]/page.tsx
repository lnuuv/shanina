import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/server'
import { OrderView } from '@/components/orders/order-view'
import type { PublicOrder } from '@/lib/types'

export const metadata: Metadata = { robots: { index: false, follow: false } }

export default async function AccountOrderPage({ params }: PageProps<'/[locale]/account/orders/[reference]'>) {
  const { locale, reference } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const ref = decodeURIComponent(reference).toUpperCase()
  if (!user) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/account/orders/${ref}`)}`)
  const { data } = await supabase.rpc('my_order', { p_reference: ref })
  const order = data as PublicOrder | null
  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      <Link href={href(locale, '/account')} className="btn btn-ghost btn-sm -ms-3 mb-6"><ArrowLeft size={16} aria-hidden className="rtl:rotate-180" /> {dict.account.orders}</Link>
      <h1 className="mb-10 font-display text-[length:var(--text-display-sm)]">{dict.account.orderDetails} <span className="num ltr inline-block">{ref}</span></h1>
      {order ? <OrderView order={order} locale={locale} dict={dict} /> : <p className="text-ink-soft">{dict.account.orderNotFound}</p>}
    </div>
  )
}
