'use client'
import Link from 'next/link'
import { AlertCircle, Trash2 } from 'lucide-react'
import { quoteLineFor, useCart } from './cart-context'
import { QuantityStepper } from './quantity'
import { useLocale } from '@/components/providers/locale'
import { ProductMedia } from '@/components/product/product-media'
import { errorMessage, fmt, plural } from '@/lib/i18n'
import { formatMoney } from '@/lib/format'
import { href, pick } from '@/lib/i18n/config'

export function CartLines({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const { items, quote, setQuantity, remove } = useCart()
  const { locale, dict, currency } = useLocale()
  return (
    <ul className="divide-y divide-line">
      {items.map((item) => {
        const line = quoteLineFor(quote, items, item.key)
        const name = pick(line ?? item, 'name', locale) || pick(item, 'name', locale)
        const variant = pick(line ?? item, 'variant_name', locale)
        const options = (line?.options ?? []).map((o) => pick(o, 'name', locale)).join(' · ')
        const total = line?.ok ? line.line_total : (line?.unit_price ?? item.price) * item.quantity
        return (
          <li key={item.key} className="flex gap-4 py-4">
            <Link href={href(locale, `/product/${item.slug}`)} onClick={onNavigate} className={`relative shrink-0 overflow-hidden rounded-[var(--radius-md)] bg-surface-2 ${compact ? 'h-20 w-16' : 'h-28 w-24'}`}>
              <ProductMedia image={item.image_path} visual={item.visual} alt={name} sizes="96px" variant="thumb" />
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={href(locale, `/product/${item.slug}`)} onClick={onNavigate} className="font-display text-[1.02rem] leading-snug hover:underline">{name}</Link>
                  {(variant || options) && <p className="mt-0.5 text-sm text-muted">{[variant, options].filter(Boolean).join(' · ')}</p>}
                </div>
                <p className="num shrink-0 font-semibold">{formatMoney(total, locale, currency)}</p>
              </div>
              {line && !line.ok && (
                <p className="flex items-center gap-1.5 text-sm text-danger" role="alert">
                  <AlertCircle size={15} aria-hidden />
                  {line.error === 'out_of_stock' && line.available != null
                    ? line.available > 0 ? fmt(dict.cart.available, { n: line.available }) : dict.product.outOfStock
                    : errorMessage(dict, line.error)}
                </p>
              )}
              <div className="mt-auto flex items-center justify-between pt-1">
                <QuantityStepper size="sm" value={item.quantity} onChange={(n) => setQuantity(item.key, n)} label={`${dict.product.quantity}: ${name}`} />
                <button type="button" onClick={() => remove(item.key)} className="icon-btn h-9 w-9 text-muted hover:text-danger" aria-label={`${dict.actions.remove}: ${name}`}>
                  <Trash2 size={17} aria-hidden />
                </button>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function CartSummary({ onCheckout }: { onCheckout?: () => void }) {
  const { items, quote, quoteError, quoting, count, minOrder } = useCart()
  const { locale, dict, currency } = useLocale()
  const hasErrors = quote?.lines.some((l) => !l.ok)
  // Below every minimum there is no way to order yet: say how much is left instead of a dead button.
  const left = quote && !quoting && minOrder > 0 ? Math.max(0, minOrder - quote.subtotal) : 0
  const canCheckout = !!quote && !hasErrors && !quoting && left === 0
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <span className="text-ink-soft">{dict.cart.subtotal} <span className="text-sm text-muted">({plural(locale, dict.cart.items, count)})</span></span>
        <span className="num text-lg font-semibold">{quote ? formatMoney(quote.subtotal, locale, currency) : quoting ? '…' : formatMoney(items.reduce((s, i) => s + i.price * i.quantity, 0), locale, currency)}</span>
      </div>
      <div className="flex items-baseline justify-between text-sm text-muted">
        <span>{dict.cart.delivery}</span><span>{dict.cart.calculatedAtCheckout}</span>
      </div>
      {quoting && <p className="text-sm text-muted" aria-live="polite">{dict.cart.checking}</p>}
      {hasErrors && <p className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger" role="alert">{dict.cart.changed}</p>}
      {quoteError && <p className="rounded-[var(--radius-md)] bg-danger-soft p-3 text-sm text-danger" role="alert">{errorMessage(dict, quoteError)}</p>}
      {left > 0 && (
        <div role="status" className="rounded-[var(--radius-md)] border border-warning/40 bg-warning-soft p-3 text-sm">
          <p className="font-semibold">{fmt(dict.cart.minLeft, { amount: formatMoney(left, locale, currency), min: formatMoney(minOrder, locale, currency) })}</p>
          <Link href={href(locale, '/shop')} onClick={onCheckout} className="mt-1.5 inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">{dict.cart.keepShopping}</Link>
        </div>
      )}
      <Link href={href(locale, '/checkout')} onClick={onCheckout} aria-disabled={!canCheckout}
        className={`btn btn-primary btn-lg w-full ${canCheckout ? '' : 'pointer-events-none opacity-50'}`}>
        {dict.actions.checkout}
      </Link>
      <p className="text-center text-xs text-muted">{dict.cart.note}</p>
    </div>
  )
}
