import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import { href, isLocale } from '@/lib/i18n/config'
import { fmt, getDictionary } from '@/lib/i18n'
import { canRememberOrders, phoneForOrder } from '@/lib/orders/cookie'
import { lookupOrder } from '@/lib/orders/lookup'
import { DEFAULT_CURRENCY, formatMoney } from '@/lib/format'
import { OrderView } from '@/components/orders/order-view'
import { ClearCart } from '@/components/cart/clear-cart'
import { CopyButton } from '@/components/ui/copy-button'
import { getStoreConfig } from '@/lib/data/catalog'
import { brandName } from '@/lib/seo'

/** The tab names the order, so a customer with several open can tell them apart. */
export async function generateMetadata({ params }: PageProps<'/[locale]/order/[reference]'>): Promise<Metadata> {
  const { locale, reference } = await params
  const robots = { index: false, follow: false }
  if (!isLocale(locale)) return { robots }
  const ref = decodeURIComponent(reference).toUpperCase().slice(0, 40)
  const brand = brandName((await getStoreConfig())?.settings, locale)
  return { title: `${getDictionary(locale).confirmation.reference} ${ref} — ${brand}`, robots }
}

export default async function OrderPage({ params, searchParams }: PageProps<'/[locale]/order/[reference]'>) {
  const { locale, reference: raw } = await params
  if (!isLocale(locale)) notFound()
  const dict = getDictionary(locale)
  const reference = decodeURIComponent(raw).toUpperCase()
  const phone = await phoneForOrder(reference)
  // "?placed=1" comes from the checkout redirect. It only counts when this browser placed that order
  // (its signed cookie holds the reference), so a typed link can't show a success message or empty the cart.
  const placed = (await searchParams).placed === '1' && (phone !== null || !canRememberOrders())
  const order = phone ? await lookupOrder(reference, phone) : null
  const trackHref = href(locale, `/track?ref=${encodeURIComponent(reference)}`)

  return (
    <div className="container-x pb-16 pt-10 md:pt-16">
      {placed && <ClearCart />}
      <header className="mb-12 max-w-3xl">
        {placed && <CheckCircle2 size={44} className="mb-5 text-success" aria-hidden />}
        <h1 className="font-display text-[length:var(--text-display-md)] leading-[1.05]">{placed ? dict.confirmation.title : `${dict.confirmation.reference} ${reference}`}</h1>
        {placed && <p className="mt-4 text-lg text-ink-soft">{dict.confirmation.lede}</p>}
        <div className="mt-8 flex flex-wrap items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
          <div className="me-auto">
            <p className="text-sm text-muted">{dict.confirmation.reference}</p>
            <p className="num ltr text-2xl font-semibold tracking-wide">{reference}</p>
            <p className="mt-1 text-sm text-muted">{dict.confirmation.keep}</p>
          </div>
          <CopyButton value={reference} />
          <Link href={trackHref} className="btn btn-primary">{dict.confirmation.track}</Link>
        </div>
        {order && order.payment?.method === 'cash' && order.payment.status === 'pending' && (
          <p className="mt-4 text-ink-soft">{fmt(dict.confirmation.cashDue, { amount: formatMoney(order.totals.total, locale, { ...DEFAULT_CURRENCY, code: order.currency }) })}</p>
        )}
      </header>
      {order ? <OrderView order={order} locale={locale} dict={dict} /> : <p className="max-w-xl text-ink-soft">{dict.confirmation.notFound}</p>}
    </div>
  )
}
