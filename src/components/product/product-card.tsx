import Link from 'next/link'
import type { Dictionary } from '@/lib/i18n'
import { href, pick, type Locale } from '@/lib/i18n/config'
import type { ProductCard as Card } from '@/lib/types'
import { Price } from '@/components/ui/price'
import { ProductMedia } from './product-media'
import { QuickAdd } from './add-to-cart'

export function ProductCard({ product, locale, dict, priority, rank }: { product: Card; locale: Locale; dict: Dictionary; priority?: boolean; rank?: number }) {
  const name = pick(product, 'name', locale)
  const size = pick(product, 'size', locale)
  const out = !product.is_available || !product.stock.in_stock
  const onSale = product.compare_at_price != null && product.compare_at_price > product.price
  return (
    <article className="group relative flex flex-col">
      {/* Pointer shortcut only: keyboard and screen-reader users reach the product through the title link. */}
      <Link href={href(locale, `/product/${product.slug}`)} className="relative block overflow-hidden rounded-[var(--radius-lg)] bg-surface-2" tabIndex={-1} aria-hidden>
        <div className="relative aspect-square transition-transform duration-[900ms] ease-[var(--ease-out-soft)] group-hover:scale-[1.035] motion-reduce:transform-none">
          <ProductMedia image={product.image_path} visual={product.visual} alt={name} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" priority={priority} />
        </div>
        {/* a cream veil that rises on hover, like milk filling the glass */}
        <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 translate-y-full bg-gradient-to-t from-[color-mix(in_oklab,var(--bg)_70%,transparent)] to-transparent transition-transform duration-500 ease-[var(--ease-out-soft)] group-hover:translate-y-0" />
      </Link>
      <span className="pointer-events-none absolute start-3 top-3 flex flex-wrap gap-1.5">
        {rank != null && <span className="badge bg-ink text-bg num">#{rank}</span>}
        {onSale && <span className="badge bg-danger text-on-danger num ltr">−{Math.round((1 - product.price / product.compare_at_price!) * 100)}%</span>}
        {out && <span className="badge bg-surface text-muted border border-line">{dict.product.outOfStock}</span>}
        {!out && product.stock.low_stock && <span className="badge bg-warning-soft text-warning">{dict.product.lowStock}</span>}
      </span>
      <div className="mt-3.5 flex flex-1 flex-col gap-1">
        <p className="text-xs text-muted">{pick(product.category, 'name', locale)}{size ? ` · ${size}` : ''}</p>
        <h3 className="font-display text-lg leading-snug">
          <Link href={href(locale, `/product/${product.slug}`)} className="link-underline">{name}</Link>
        </h3>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2">
          <Price value={product.has_variants ? product.price_from : product.price} compareAt={product.compare_at_price} from={product.has_variants && product.price_from !== product.price} perKg={product.sell_by_weight} className="whitespace-nowrap text-[0.95rem] font-semibold" />
          <QuickAdd product={product} className="max-sm:!px-3" />
        </div>
      </div>
    </article>
  )
}

export function ProductCardSkeleton() {
  return (
    <div aria-hidden>
      <div className="skeleton aspect-square rounded-[var(--radius-lg)]" />
      <div className="skeleton mt-4 h-3 w-1/3" />
      <div className="skeleton mt-2 h-5 w-2/3" />
      <div className="skeleton mt-4 h-9 w-full rounded-full" />
    </div>
  )
}
