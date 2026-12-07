'use client'
import { useLocale } from '@/components/providers/locale'
import { formatMoney } from '@/lib/format'

export function Price({ value, compareAt, from, perKg, className = '' }: { value: number; compareAt?: number | null; from?: boolean; perKg?: boolean; className?: string }) {
  const { locale, dict, currency } = useLocale()
  const onSale = compareAt != null && compareAt > value
  return (
    <span className={`num inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
      {from && <span className="text-xs font-medium text-muted">{dict.product.from}</span>}
      <span className={onSale ? 'text-danger' : undefined}>{formatMoney(value, locale, currency)}</span>
      {perKg && <span className="text-xs font-medium text-muted">/ {dict.product.perKg}</span>}
      {onSale && <s className="text-sm text-muted" aria-label="was">{formatMoney(compareAt, locale, currency)}</s>}
    </span>
  )
}
