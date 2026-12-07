import { Check, CircleX, RotateCcw } from 'lucide-react'
import type { Dictionary } from '@/lib/i18n'
import { pick, type Locale } from '@/lib/i18n/config'
import { DEFAULT_CURRENCY, formatDateTime, formatMoney } from '@/lib/format'
import type { PublicOrder } from '@/lib/types'
import { ProductMedia } from '@/components/product/product-media'

/** Customer-facing order: status timeline, items, totals. Never shows internal notes (the API does not return them). */
export function OrderView({ order, locale, dict, idPrefix = '' }: { order: PublicOrder; locale: Locale; dict: Dictionary; idPrefix?: string }) {
  const currency = { ...DEFAULT_CURRENCY, code: order.currency }
  const money = (n: number) => formatMoney(n, locale, currency)
  const reached = new Map(order.timeline.map((t) => [t.status, t.at]))
  const currentIdx = order.steps.findIndex((s) => s.key === order.status)
  const terminal = order.status === 'cancelled' || order.status === 'returned'
  const lastReached = terminal ? Math.max(...order.steps.map((s, i) => (reached.has(s.key) ? i : -1))) : currentIdx

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <section aria-labelledby={`${idPrefix}timeline-h`} className="card p-6 md:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id={`${idPrefix}timeline-h`} className="font-display text-2xl">{dict.track.timeline}</h2>
          <span className={`badge ${terminal ? 'bg-danger-soft text-danger' : order.status === 'delivered' ? 'bg-success-soft text-success' : 'bg-brand-soft text-brand'}`}>
            {pick(order, 'status_name', locale)}
          </span>
        </div>
        {terminal && (
          <p className="mt-5 flex items-center gap-2 rounded-[var(--radius-md)] bg-danger-soft p-3 text-danger">
            {order.status === 'cancelled' ? <CircleX size={18} aria-hidden /> : <RotateCcw size={18} aria-hidden />}
            {order.status === 'cancelled' ? dict.track.cancelled : dict.track.returned}
          </p>
        )}
        <ol className="mt-8 space-y-0">
          {order.steps.map((s, i) => {
            const done = i <= lastReached && (reached.has(s.key) || i < lastReached)
            const current = !terminal && i === currentIdx
            const at = reached.get(s.key)
            return (
              <li key={s.key} className="relative flex gap-4 pb-8 last:pb-0" aria-current={current ? 'step' : undefined}>
                {i < order.steps.length - 1 && (
                  <span aria-hidden className={`absolute start-[15px] top-8 h-[calc(100%-2rem)] w-0.5 ${i < lastReached ? 'bg-brand' : 'bg-line'}`} />
                )}
                <span className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 ${done ? 'border-brand bg-brand text-on-brand' : 'border-line-strong bg-surface text-muted'} ${current ? 'ring-4 ring-brand-soft' : ''}`}>
                  {done ? <Check size={16} aria-hidden /> : <span className="num text-xs">{i + 1}</span>}
                </span>
                <div className="pt-1">
                  <p className={`font-semibold ${done ? '' : 'text-muted'}`}>{pick(s, 'name', locale)}</p>
                  {at && <p className="num text-sm text-muted">{formatDateTime(at, locale)}</p>}
                  {current && <p className="text-sm text-brand">{dict.track.current}</p>}
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <aside className="space-y-6">
        <div className="card p-6">
          <h2 className="mb-4 font-display text-xl">{dict.track.items}</h2>
          <ul className="space-y-3">
            {order.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-surface-2">
                  <ProductMedia image={it.image_path} visual={it.visual} alt="" sizes="48px" variant="thumb" />
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium">{pick(it, 'name', locale)} <span className="num text-muted">× {it.quantity}</span></span>
                  {(it.variant_name_en || it.options.length > 0) && (
                    <span className="block text-xs text-muted">{[pick(it, 'variant_name', locale), ...it.options.map((o) => pick(o, 'name', locale))].filter(Boolean).join(' · ')}</span>
                  )}
                  {it.returned_quantity > 0 && <span className="num block text-xs text-warning">↺ {it.returned_quantity}</span>}
                </span>
                <span className="num text-sm font-semibold">{money(it.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-5 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between"><dt className="text-ink-soft">{dict.cart.subtotal}</dt><dd className="num">{money(order.totals.subtotal)}</dd></div>
            {order.totals.discount > 0 && <div className="flex justify-between text-success"><dt>{dict.cart.discount}</dt><dd className="num">− {money(order.totals.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-ink-soft">{dict.cart.delivery}</dt><dd className="num">{order.totals.fee > 0 ? money(order.totals.fee) : dict.checkout.free}</dd></div>
            {order.totals.tax > 0 && <div className="flex justify-between text-muted"><dt>{order.tax_inclusive ? dict.checkout.taxIncluded : dict.checkout.tax}</dt><dd className="num">{money(order.totals.tax)}</dd></div>}
            <div className="flex justify-between border-t border-line pt-3 text-base font-semibold"><dt>{dict.cart.total}</dt><dd className="num">{money(order.totals.total)}</dd></div>
          </dl>
        </div>
        <div className="card space-y-3 p-6 text-sm">
          <p className="flex justify-between gap-4"><span className="text-muted">{dict.track.placed}</span><span className="num">{formatDateTime(order.created_at, locale)}</span></p>
          {order.payment && (
            <p className="flex justify-between gap-4"><span className="text-muted">{dict.track.payment}</span>
              <span className="text-end">{order.payment.method === 'cash' && order.payment.status === 'pending' ? dict.checkout.cash
                : `${order.payment.method === 'cash' ? dict.checkout.cash : dict.checkout.online} · ${dict.track.paymentStatus[order.payment.status as keyof typeof dict.track.paymentStatus] ?? order.payment.status}`}</span></p>
          )}
          {order.delivery.address && (
            <div className="flex justify-between gap-4"><span className="text-muted">{dict.track.delivery}</span>
              <span className="text-end">{[...new Set([locale === 'ar' ? order.delivery.zone_name_ar : order.delivery.zone_name_en, order.delivery.area, order.delivery.address].map((x) => x?.trim()).filter(Boolean))].join(locale === 'ar' ? '، ' : ', ')}</span></div>
          )}
          <p className="flex justify-between gap-4"><span className="text-muted">{dict.track.updated}</span><span className="num">{formatDateTime(order.updated_at, locale)}</span></p>
        </div>
      </aside>
    </div>
  )
}
