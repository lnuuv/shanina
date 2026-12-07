'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Check, Plus } from 'lucide-react'
import { useCart } from '@/components/cart/cart-context'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'
import type { ProductCard } from '@/lib/types'

/** Quick add for simple products; products with sizes/options open the product page instead. */
export function QuickAdd({ product, className = '' }: { product: ProductCard; className?: string }) {
  const { add, setOpen } = useCart()
  const { locale, dict } = useLocale()
  const [done, setDone] = useState(false)
  const inStock = product.is_available && product.stock.in_stock

  if (!inStock) {
    return <span className={`btn btn-sm btn-secondary pointer-events-none border-dashed text-muted ${className}`}>{dict.actions.soldOut}</span>
  }
  if (product.sell_by_weight) {
    return <Link href={href(locale, `/product/${product.slug}`)} className={`btn btn-sm btn-secondary ${className}`}>{dict.product.chooseWeight}</Link>
  }
  if (product.has_options || (product.has_variants && !product.default_variant_id)) {
    return <Link href={href(locale, `/product/${product.slug}`)} className={`btn btn-sm btn-secondary ${className}`}>{dict.actions.choose}</Link>
  }
  return (
    <button
      type="button"
      className={`btn btn-sm btn-primary ${className}`}
      onClick={() => {
        add({
          product_id: product.id, variant_id: product.default_variant_id, option_ids: [], slug: product.slug,
          name_en: product.name_en, name_ar: product.name_ar, image_path: product.image_path, visual: product.visual, price: product.price,
        })
        setDone(true)
        setOpen(true)
        window.setTimeout(() => setDone(false), 1400)
      }}
      aria-label={`${dict.actions.addToCart}: ${locale === 'ar' ? product.name_ar : product.name_en}`}
    >
      {done ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
      {done ? dict.actions.added : dict.actions.addToCart}
    </button>
  )
}
