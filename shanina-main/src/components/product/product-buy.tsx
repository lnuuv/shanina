'use client'
import { useMemo, useState } from 'react'
import { Check, Scale, ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/cart/cart-context'
import { QuantityStepper } from '@/components/cart/quantity'
import { useLocale } from '@/components/providers/locale'
import { formatMoney, weightLabel, weightPrice } from '@/lib/format'
import { fmt } from '@/lib/i18n'
import { pick } from '@/lib/i18n/config'
import type { ProductDetail } from '@/lib/types'
import { useVariantImage } from './variant-image'

const QUICK_WEIGHTS = [250, 500, 1000]
const MIN_G = 50
const MAX_G = 20000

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
  const variantImage = useVariantImage()
  // Sold by weight: catalog price is per kilo; the customer picks a quick weight or types grams.
  const byWeight = !!product.sell_by_weight
  const [grams, setGrams] = useState(1000)
  const [custom, setCustom] = useState('')
  // What was typed is kept as typed: "12.5" or "-5" is reported, never quietly turned into 125 or 5.
  const customText = custom.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  const customDigits = /^\d+$/.test(customText)
  const customGrams = customText === '' ? null : customDigits ? Number(customText) : NaN
  const weight = customGrams != null ? customGrams : grams
  const weightOk = !byWeight || (Number.isInteger(weight) && weight >= MIN_G && weight <= MAX_G)
  const weightError = customGrams != null && !customDigits ? dict.product.weightDigits : dict.errors.invalid_weight

  const variant = product.variants.find((v) => v.id === variantId) ?? null
  const options = product.option_groups.flatMap((g) => g.options.filter((o) => picked[g.id]?.includes(o.id)))
  const base = (variant ? variant.price : product.price) + options.reduce((s, o) => s + o.price_delta, 0)
  const unit = byWeight ? (weightOk ? weightPrice(base, weight) : 0) : base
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

  const pickVariant = (id: string) => {
    setVariantId(id)
    variantImage?.setImage(product.variants.find((v) => v.id === id)?.image_path ?? null)
  }

  const onAdd = () => {
    if (!available || missing.length || !weightOk) return
    const w = byWeight ? weight : null
    const label = (l: 'ar' | 'en', name: string | null | undefined) => [name, w ? weightLabel(w, l) : null].filter(Boolean).join(' · ') || null
    add({
      product_id: product.id, variant_id: variant?.id ?? null, option_ids: options.map((o) => o.id), weight_grams: w, slug: product.slug,
      name_en: product.name_en, name_ar: product.name_ar, variant_name_en: label('en', variant?.name_en), variant_name_ar: label('ar', variant?.name_ar),
      image_path: variant?.image_path || product.image_path, visual: product.visual, price: unit,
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
        {byWeight && <p className="num mt-1 text-sm text-muted">{fmt(dict.product.pricePerKg, { price: formatMoney(base, locale, currency) })}{weightOk ? ` · ${weightLabel(weight, locale)}` : ''}</p>}
        {qty > 1 && <p className="num mt-1 text-sm text-muted">{formatMoney(unit, locale, currency)} × {qty}</p>}
        <p className="mt-2 text-sm text-muted">{dict.product.priceNote}</p>
      </div>

      {product.variants.length > 0 && (
        <fieldset>
          <legend className="label mb-3">{dict.product.variants}</legend>
          <div className="flex flex-wrap gap-2.5">
            {product.variants.map((v) => (
              <label key={v.id} className={`relative cursor-pointer ${v.in_stock ? '' : 'cursor-not-allowed'}`}>
                <input type="radio" name="variant" className="peer sr-only" value={v.id} checked={variantId === v.id} disabled={!v.in_stock} onChange={() => pickVariant(v.id)} />
                <span className="flex min-h-14 min-w-24 flex-col justify-center rounded-[var(--radius-md)] border border-line-strong px-4 py-2 transition peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:shadow-[inset_0_0_0_1px_var(--brand)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] peer-disabled:opacity-45">
                  <span className="font-semibold">{pick(v, 'name', locale)}</span>
                  <span className="num text-sm text-muted">{v.in_stock ? `${formatMoney(v.price, locale, currency)}${byWeight ? ` / ${dict.product.perKg}` : ''}` : dict.product.outOfStock}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {byWeight && (
        <fieldset>
          <legend className="label mb-3 flex items-center gap-2"><Scale size={16} aria-hidden /> {dict.product.weight}</legend>
          <div role="radiogroup" className="flex flex-wrap gap-2.5">
            {QUICK_WEIGHTS.map((g) => {
              const on = customGrams == null && grams === g
              return (
                <button key={g} type="button" role="radio" aria-checked={on} onClick={() => { setGrams(g); setCustom('') }}
                  className={`flex min-h-14 min-w-24 flex-col justify-center rounded-[var(--radius-md)] border px-4 py-2 text-start transition ${on ? 'border-brand bg-brand-soft shadow-[inset_0_0_0_1px_var(--brand)]' : 'border-line-strong'}`}>
                  <span className="num font-semibold">{weightLabel(g, locale)}</span>
                  <span className="num text-sm text-muted">{formatMoney(weightPrice(base, g), locale, currency)}</span>
                </button>
              )
            })}
            <label className={`flex min-h-14 min-w-36 flex-col justify-center rounded-[var(--radius-md)] border px-3 py-1.5 transition ${customGrams != null ? 'border-brand bg-brand-soft shadow-[inset_0_0_0_1px_var(--brand)]' : 'border-line-strong'}`}>
              <span className="text-xs text-muted">{dict.product.customWeight}</span>
              <span className="flex items-center gap-1.5">
                <input type="text" inputMode="numeric" maxLength={6} value={custom} placeholder="750" dir="ltr"
                  onChange={(e) => setCustom(e.target.value)} aria-describedby="w-hint" aria-invalid={weightOk ? undefined : true}
                  className="num w-20 bg-transparent font-semibold outline-none" aria-label={`${dict.product.customWeight} (${dict.product.grams})`} />
                <span className="text-sm text-muted">{dict.product.grams}</span>
              </span>
            </label>
          </div>
          <p id="w-hint" className={`mt-2 text-xs ${weightOk ? 'text-muted' : 'text-danger'}`}>{weightOk ? dict.product.weightHint : weightError}</p>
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
        <button type="button" onClick={onAdd} disabled={!available || missing.length > 0 || !weightOk} className="btn btn-primary btn-lg min-w-[220px] flex-1 disabled:opacity-50">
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
