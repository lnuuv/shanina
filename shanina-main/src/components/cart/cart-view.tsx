'use client'
import Link from 'next/link'
import { ShoppingBag } from 'lucide-react'
import { useCart } from './cart-context'
import { CartLines, CartSummary } from './cart-lines'
import { useLocale } from '@/components/providers/locale'
import { href } from '@/lib/i18n/config'

/** Full-page cart (mobile primary, also reachable on desktop). */
export function CartView() {
  const { items, ready } = useCart()
  const { locale, dict } = useLocale()
  if (!ready) return <div className="skeleton h-64 rounded-[var(--radius-xl)]" aria-busy="true" />
  if (items.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-surface-2 text-muted"><ShoppingBag size={26} aria-hidden /></span>
        <h2 className="mt-5 font-display text-2xl">{dict.cart.empty}</h2>
        <p className="mt-2 text-ink-soft">{dict.cart.emptyHint}</p>
        <Link href={href(locale, '/shop')} className="btn btn-primary mt-6">{dict.actions.shopNow}</Link>
      </div>
    )
  }
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
      <CartLines />
      <aside className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
        <div className="card p-6"><CartSummary /></div>
        <Link href={href(locale, '/shop')} className="btn btn-ghost mt-3 w-full">{dict.actions.continueShopping}</Link>
      </aside>
    </div>
  )
}
