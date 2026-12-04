'use client'
import { useMemo, useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/cart/cart-context'
import { QuantityStepper } from '@/components/cart/quantity'
import { useLocale } from '@/components/providers/locale'
import { formatMoney } from '@/lib/format'
import { fmt } from '@/lib/i18n'
import { pick } from '@/lib/i18n/config'
import type { ProductDetail } from '@/lib/types'

/**
 * Variant / option / quantity picker. The price shown here is a preview computed from the
 * server's catalog data; the cart and checkout re-price everything on the server.
 */
export function ProductBuy({ product }: { product: ProductDetail }) {
  const { locale, dict, currency } = useLocale()
  const { add, setOpen } = useCart()
  const firstVariant = product.variants.find((v) => v.is_default && v.in_stock) ?? product.variants.find((v) => v.in_stock) ?? product.variants[0]
  const [variantId, setVariantId] = useState<string | null>(firstVariant?.id ?? null)
  const [picked, setPicked] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(product.option_groups.map((g) => [g.id, g.options.filter((o) => o.is_default).map((o) => o.id)])))
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)

  const variant = product.variants.find((v) => v.id === variantId) ?? null
  const options = product.option_groups.flatMap((g) => g.options.filter((o) => picked[g.id]?.includes(o.id)))
  const unit = (variant ? variant.price : product.price) + options.reduce((s, o) => s + o.price_delta, 0)
  const missing = product.option_groups.filter((g) => (picked[g.id]?.length ?? 0) < g.min_select)
  const available = product.is_available && (variant ? variant.in_stock : product.stock.in_stock)
  const maxQty = useMemo(() => {
    const a = product.variants.length ? null : product.stock.available
    return Math.max(1, Math.min(50, a ?? 50))
  }, [product])

  const toggle = (groupId: string, optionId: string, single: boolean, max: number | null) => {
    setPicked((p) => {
      const cur = p[groupId] ?? []
      if (single) return { ...p, [groupId]: cur.includes(optionId) && !product.option_groups.find((g) => g.id === groupId)?.min_select ? [] : [optionId] }
      if (cur.includes(optionId)) return { ...p, [groupId]: cur.filter((x) => x !== optionId) }
      if (max != null && cur.length >= max) return p
      return { ...p, [groupId]: [...cur, optionId] }
    })
  }

  const onAdd = () => {
    if (!available || missing.length) return
    add({
      product_id: product.id, variant_id: variant?.id ?? null, option_ids: options.map((o) => o.id), slug: product.slug,
      name_en: product.name_en, name_ar: product.name_ar, variant_name_en: variant?.name_en ?? null, variant_name_ar: variant?.name_ar ?? null,
      image_path: product.image_path, visual: product.visual, price: unit,
    }, qty)
    setAdded(true); setOpen(true)
    window.setTimeout(() => setAdded(false), 1600)
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="num flex flex-wrap items-baseline gap-3 text-3xl font-semibold">
          <span className={product.compare_at_price && product.compare_at_price > unit ? 'text-danger' : undefined}>{formatMoney(unit * qty, locale, currency)}</span>
          {product.compare_at_price != null && product.compare_at_price > product.price && !variant && (
            <s className="text-lg font-normal text-muted">{formatMoney(product.compare_at_price * qty, locale, currency)}</s>
          )}
        </p>
        {qty > 1 && <p className="num mt-1 text-sm text-muted">{formatMoney(unit, locale, currency)} × {qty}</p>}
        <p className="mt-2 text-sm text-muted">{dict.product.priceNote}</p>
      </div>

      {product.variants.length > 0 && (
        <fieldset>
          <legend className="label mb-3">{dict.product.variants}</legend>
          <div className="flex flex-wrap gap-2.5">
            {product.variants.map((v) => (
              <label key={v.id} className={`relative cursor-pointer ${v.in_stock ? '' : 'cursor-not-allowed'}`}>
                <input type="radio" name="variant" className="peer sr-only" value={v.id} checked={variantId === v.id} disabled={!v.in_stock} onChange={() => setVariantId(v.id)} />
                <span className="flex min-h-14 min-w-24 flex-col justify-center rounded-[var(--radius-md)] border border-line-strong px-4 py-2 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:shadow-[inset_0_0_0_1px_var(--brand)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] peer-disabled:opacity-45">
                  <span className="font-semibold">{pick(v, 'name', locale)}</span>
                  <span className="num text-sm text-muted">{v.in_stock ? formatMoney(v.price, locale, currency) : dict.product.outOfStock}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {product.option_groups.map((g) => {
        const single = g.max_select === 1
        return (
          <fieldset key={g.id}>
            <legend className="label mb-3 flex items-center gap-2">
              {pick(g, 'name', locale)}
              <span className="text-xs font-normal text-muted">
                {g.min_select > 0 ? dict.product.required : dict.product.optional}
                {!single && g.max_select ? ` · ${fmt(dict.product.upTo, { n: g.max_select })}` : ''}
              </span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {g.options.map((o) => {
                const on = picked[g.id]?.includes(o.id) ?? false
                return (
                  <button key={o.id} type="button" role={single ? 'radio' : 'checkbox'} aria-checked={on} className="chip" aria-pressed={on}
                    onClick={() => toggle(g.id, o.id, single, g.max_select)}>
                    {on && <Check size={14} aria-hidden />}
                    {pick(o, 'name', locale)}
                    {o.price_delta !== 0 && <span className="num text-xs opacity-75">{o.price_delta > 0 ? '+' : '−'}{formatMoney(Math.abs(o.price_delta), locale, currency)}</span>}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}

      <div className="flex flex-wrap items-center gap-3">
        <QuantityStepper value={qty} onChange={(n) => setQty(Math.max(1, Math.min(maxQty, n)))} max={maxQty} label={dict.product.quantity} />
        <button type="button" onClick={onAdd} disabled={!available || missing.length > 0} className="btn btn-primary btn-lg min-w-[220px] flex-1 disabled:opacity-50">
          {added ? <Check size={19} aria-hidden /> : <ShoppingBag size={19} aria-hidden />}
          {!available ? dict.product.outOfStock : added ? dict.actions.added : dict.actions.addToCart}
        </button>
      </div>
      <p className="text-sm" aria-live="polite">
        {!available ? <span className="text-muted">{dict.product.unavailable}</span>
          : !variant && product.stock.low_stock ? <span className="text-warning">{product.stock.available != null ? fmt(dict.product.leftInStock, { n: product.stock.available }) : dict.product.lowStock}</span>
          : <span className="inline-flex items-center gap-2 text-success"><span className="h-2 w-2 rounded-full bg-success" />{dict.product.inStock}</span>}
      </p>
    </div>
  )
}
