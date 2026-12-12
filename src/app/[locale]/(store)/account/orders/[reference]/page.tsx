import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { getDictionary } from '@/lib/i18n'
import { createClient } from '@/lib/supabase/server'
import { OrderView } from '@/components/orders/order-view'
import type { PublicOrder } from '@/lib/types'
import { getStoreConfig } from '@/lib/data/catalog'
import { brandName } from '@/lib/seo'

/** The tab names the order, so a customer with several open can tell them apart. */
export async function generateMetadata({ params }: PageProps<'/[locale]/account/orders/[reference]'>): Promise<Metadata> {
  const { locale, reference } = await params
  const robots = { index: false, follow: false }
  if (!isLocale(locale)) return { robots }
  const ref = decodeURIComponent(reference).toUpperCase().slice(0, 40)
  const brand = brandName((await getStoreConfig())?.settings, locale)
  return { title: `${getDictionary(locale).confirmation.reference} ${ref} — ${brand}`, robots }
}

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
