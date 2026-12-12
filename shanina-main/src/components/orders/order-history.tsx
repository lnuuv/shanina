import { ChevronDown, Package } from 'lucide-react'
import { plural, type Dictionary } from '@/lib/i18n'
import { href, pick, type Locale } from '@/lib/i18n/config'
import { DEFAULT_CURRENCY, formatDateTime, formatMoney } from '@/lib/format'
import type { PublicOrder } from '@/lib/types'
import { ProductMedia } from '@/components/product/product-media'
import { EmptyState } from '@/components/ui/states'
import { OrderView } from './order-view'

const isActive = (o: PublicOrder) => !o.is_final && !o.is_cancelled

/** A signed-in customer's orders: the ones still on their way open at the top, past ones folded below. */
export function OrderHistory({ orders, locale, dict }: { orders: PublicOrder[]; locale: Locale; dict: Dictionary }) {
  if (orders.length === 0) {
    return <EmptyState icon={Package} title={dict.track.noOrders} action={{ href: href(locale, '/shop'), label: dict.actions.shopNow }} />
  }
  const active = orders.filter(isActive)
  const past = orders.filter((o) => !isActive(o))
  return (
    <div className="space-y-12">
      {active.length > 0 && (
        <section aria-labelledby="active-h">
          <h2 id="active-h" className="mb-5 font-display text-2xl">{dict.track.active}</h2>
          <div className="space-y-4">{active.map((o) => <OrderCard key={o.reference} order={o} locale={locale} dict={dict} open={active.length === 1} />)}</div>
        </section>
      )}
      {past.length > 0 && (
        <section aria-labelledby="past-h">
          <h2 id="past-h" className="mb-5 font-display text-2xl">{dict.track.past}</h2>
          <div className="space-y-4">{past.map((o) => <OrderCard key={o.reference} order={o} locale={locale} dict={dict} />)}</div>
        </section>
      )}
    </div>
  )
}

function OrderCard({ order, locale, dict, open = false }: { order: PublicOrder; locale: Locale; dict: Dictionary; open?: boolean }) {
  const money = formatMoney(order.totals.total, locale, { ...DEFAULT_CURRENCY, code: order.currency })
  const tone = order.is_cancelled || order.status === 'returned' ? 'bg-danger-soft text-danger'
    : order.status === 'delivered' ? 'bg-success-soft text-success' : 'bg-brand-soft text-brand'
  const count = order.items.reduce((n, it) => n + it.quantity, 0)
  return (
    <details open={open} className="group card overflow-hidden">
      <summary className="flex cursor-pointer list-none items-center gap-4 p-4 md:p-5 [&::-webkit-details-marker]:hidden">
        <span className="flex shrink-0 -space-x-3 rtl:space-x-reverse" aria-hidden>
          {order.items.slice(0, 3).map((it, i) => (
            <span key={i} className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-surface bg-surface-2">
              <ProductMedia image={it.image_path} visual={it.visual} alt="" sizes="48px" variant="thumb" />
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="num ltr font-semibold">{order.reference}</span>
            <span className={`badge ${tone}`}>{pick(order, 'status_name', locale)}</span>
          </span>
          <span className="num mt-1 block text-sm text-muted">
            {formatDateTime(order.created_at, locale)} · {plural(locale, dict.track.itemsCount, count)}
          </span>
        </span>
        <span className="num shrink-0 font-semibold">{money}</span>
        <ChevronDown size={18} className="shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-line bg-surface-2/40 p-4 md:p-6">
        <OrderView order={order} locale={locale} dict={dict} idPrefix={`o-${order.reference}-`} />
      </div>
    </details>
  )
}
